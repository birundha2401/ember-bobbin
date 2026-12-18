(function (global) {
  'use strict';

  const EmberBobbin = (global.EmberBobbin = global.EmberBobbin || {});

  /**
   * Central configuration for logical canvas dimensions, palette, typography,
   * and particle simulation defaults.
   */
  EmberBobbin.CONFIG = Object.freeze({
    LOGICAL_WIDTH: 1280,
    LOGICAL_HEIGHT: 720,
    MAX_DELTA_TIME: 0.05,
    MAX_DPR: 2.5,
    VIEWPORT_PADDING: 0,

    PLAYABLE_AREA: Object.freeze({
      x: 336,
      y: 112,
      width: 608,
      height: 456,
    }),

    BOBBIN: Object.freeze({
      NODE_A_OFFSET_X: -162,
      NODE_B_OFFSET_X: 162,
      NODE_OFFSET_Y: 24,
      OUTER_RADIUS: 48,
      WINDING_RADIUS: 31,
      CORE_RADIUS: 18,
      HIT_RADIUS: 58,
      BASE_ANGULAR_VELOCITY: 0.35,
      INTERACT_ANGULAR_VELOCITY: 3.4,
      BASE_TENSION: 0.32,
      INTERACT_TENSION: 0.76,
      MAX_TENSION: 0.96,
      OPTIMAL_TENSION_MIN: 0.55,
      OPTIMAL_TENSION_MAX: 0.88,
      WRAP_SPEED: 0.88,
    }),

    SPOOL: Object.freeze({
      CONSUMPTION_PER_WRAP: 10,
      LOW_THRESHOLD_RATIO: 0.25,
      LEVEL_CAPACITIES: Object.freeze({
        1: 60,
        2: 80,
        3: 90,
        4: 105,
        5: 125,
      }),
    }),

    FONTS: Object.freeze({
      DISPLAY: '"Cinzel", Georgia, "Times New Roman", serif',
      UI: '"Inter", system-ui, -apple-system, sans-serif',
    }),

    PALETTE: Object.freeze({
      obsidianDeep: '#090606',
      charcoalForge: '#150d0a',
      sootSlate: '#1f1512',
      ironDark: '#262120',
      ironMid: '#433b38',
      ironLight: '#766b65',
      steelHighlight: '#b9aea4',
      bronzeRim: '#9b6434',
      goldTrim: '#d89b4b',
      emberCore: '#fff1b8',
      emberHot: '#ff9c2a',
      emberMid: '#ff5514',
      emberDeep: '#9e1f08',
      ashText: '#c4b4a5',
      ivoryText: '#f7ece1',
    }),

    EMBERS: Object.freeze({
      BACKGROUND_COUNT: 55,
      FOREGROUND_COUNT: 28,
      ASH_COUNT: 32,
    }),
  });
})(window);
