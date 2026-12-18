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
      NODE_OFFSET_Y: 0,
      OUTER_RADIUS: 48,
      WINDING_RADIUS: 31,
      CORE_RADIUS: 18,
      HIT_RADIUS: 58,
      BASE_ANGULAR_VELOCITY: 0.85,
      INTERACT_ANGULAR_VELOCITY: 2.6,
      BASE_TENSION: 0.35,
      INTERACT_TENSION: 0.78,
      WINDING_RATE: 0.18,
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
