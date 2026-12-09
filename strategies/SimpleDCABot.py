"""
Simple DCA Bot — ARB/USDT
==========================

A classic dollar-cost-averaging grid bot:

  * Entry        : immediate (unconditional long entry)
  * Base order   : 50 USDT (config ``stake_amount``)
  * Safety order : 50 USDT each, triggered every -5% below the *last filled* entry
  * Max SOs      : 19   (1 base + 19 safety = 20 orders, 1000 USDT total exposure)
  * Take profit  : +1% on the average entry price (``minimal_roi``)
  * Stop loss    : disabled (``stoploss = -1``)

After a take-profit the position closes and the next candle re-enters
immediately, so the bot keeps cycling.

The dry-run wallet is 1100 USDT on purpose: 1000 USDT is the maximum position
(exposure) and the extra 100 USDT covers exchange fees so the last safety order
can still fill.

All knobs are class attributes — change them here, nothing else.
"""

from datetime import datetime

from pandas import DataFrame

from freqtrade.persistence import Trade
from freqtrade.strategy import IStrategy


class SimpleDCABot(IStrategy):
    INTERFACE_VERSION = 3

    # --- market / timing ---------------------------------------------------
    timeframe = "1m"
    can_short = False
    # Evaluate signals only once per finished candle (prevents same-candle
    # re-entry churn after a 1% take-profit).
    process_only_new_candles = True
    startup_candle_count = 5

    # --- exits -------------------------------------------------------------
    # +1% profit measured against the average entry price of the whole position
    minimal_roi = {"0": 0.01}
    # -1.0 == -100%: effectively "no stop loss"
    stoploss = -1.0
    trailing_stop = False
    use_exit_signal = False
    exit_profit_only = False
    ignore_roi_if_entry_signal = False

    # --- DCA / safety orders ----------------------------------------------
    position_adjustment_enable = True
    # Extra entries allowed after the base order -> 19 safety orders
    max_entry_position_adjustment = 19

    # Trigger a safety order when price is 5% below the last filled entry
    price_deviation = 0.05
    # Multiplier applied to the deviation on every further step (1.0 = always 5%)
    safety_order_step_scale = 1.0
    # USDT size of each safety order
    safety_order_stake = 50.0
    # Multiplier applied to the stake on every further step (1.0 = always 50 USDT)
    safety_order_volume_scale = 1.0

    # ------------------------------------------------------------------
    # Indicators — none needed
    # ------------------------------------------------------------------
    def populate_indicators(self, dataframe: DataFrame, metadata: dict) -> DataFrame:
        return dataframe

    # ------------------------------------------------------------------
    # Entry — always on
    # ------------------------------------------------------------------
    def populate_entry_trend(self, dataframe: DataFrame, metadata: dict) -> DataFrame:
        dataframe["enter_long"] = 1
        dataframe["enter_tag"] = "instant"
        return dataframe

    # ------------------------------------------------------------------
    # Exit — handled by minimal_roi (+1% on average entry)
    # ------------------------------------------------------------------
    def populate_exit_trend(self, dataframe: DataFrame, metadata: dict) -> DataFrame:
        return dataframe

    # ------------------------------------------------------------------
    # DCA: called on every bot loop for each open trade
    # ------------------------------------------------------------------
    def adjust_trade_position(
        self,
        trade: Trade,
        current_time: datetime,
        current_rate: float,
        current_profit: float,
        min_stake: float | None,
        max_stake: float,
        current_entry_rate: float,
        current_exit_rate: float,
        current_entry_profit: float,
        current_exit_profit: float,
        **kwargs,
    ) -> float | tuple[float | None, str | None] | None:
        filled = sorted(
            trade.select_filled_orders("buy"), key=lambda o: o.order_date
        )
        entries = len(filled)
        if entries == 0 or entries > self.max_entry_position_adjustment:
            return None

        last_price = filled[-1].safe_price or trade.open_rate
        if not last_price:
            return None

        # 5%, 5%, 5% ... below the previous fill (step scale = 1.0)
        deviation = self.price_deviation * (self.safety_order_step_scale ** (entries - 1))
        trigger_price = last_price * (1.0 - deviation)
        if current_rate > trigger_price:
            return None

        stake = self.safety_order_stake * (self.safety_order_volume_scale ** (entries - 1))
        if min_stake is not None:
            stake = max(stake, min_stake)
        if max_stake is not None:
            stake = min(stake, max_stake)
        if stake <= 0:
            return None

        return stake, f"so_{entries}"
