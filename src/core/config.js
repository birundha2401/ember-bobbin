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

    TENSION: Object.freeze({
      LEVEL_SETTINGS: Object.freeze({
        1: Object.freeze({
          baseTension: 0.28,
          safeMin: 0.40,
          safeMax: 0.80,
          snapLimit: 0.98,
          riseRate: 0.22,
          coolRate: 0.34,
          dragMultiplier: 0.14,
          snapCooldown: 1.1,
          excessSpeedScale: 0.55,
          excessWearScale: 1.35,
        }),
        2: Object.freeze({
          baseTension: 0.30,
          safeMin: 0.42,
          safeMax: 0.78,
          snapLimit: 0.96,
          riseRate: 0.24,
          coolRate: 0.31,
          dragMultiplier: 0.16,
          snapCooldown: 1.2,
          excessSpeedScale: 0.52,
          excessWearScale: 1.4,
        }),
        3: Object.freeze({
          baseTension: 0.32,
          safeMin: 0.44,
          safeMax: 0.75,
          snapLimit: 0.95,
          riseRate: 0.26,
          coolRate: 0.28,
          dragMultiplier: 0.18,
          snapCooldown: 1.3,
          excessSpeedScale: 0.50,
          excessWearScale: 1.45,
        }),
        4: Object.freeze({
          baseTension: 0.34,
          safeMin: 0.46,
          safeMax: 0.73,
          snapLimit: 0.94,
          riseRate: 0.28,
          coolRate: 0.26,
          dragMultiplier: 0.20,
          snapCooldown: 1.4,
          excessSpeedScale: 0.48,
          excessWearScale: 1.5,
        }),
        5: Object.freeze({
          baseTension: 0.36,
          safeMin: 0.48,
          safeMax: 0.72,
          snapLimit: 0.93,
          riseRate: 0.30,
          coolRate: 0.26,
          dragMultiplier: 0.22,
          snapCooldown: 1.5,
          excessSpeedScale: 0.48,
          excessWearScale: 1.55,
        }),
      }),
    }),

    CONVEYOR: Object.freeze({
      REVERSAL_INTERVAL: 3,
      COMPONENT_TYPES: Object.freeze(['spool-bit', 'shuttle', 'ember-eyelet']),
      TRACK_TEMPLATES: Object.freeze({
        upper: Object.freeze({
          id: 'upper',
          x: 382,
          y: 264,
          width: 516,
          height: 22,
          direction: 'right',
        }),
        lower: Object.freeze({
          id: 'lower',
          x: 382,
          y: 478,
          width: 516,
          height: 22,
          direction: 'left',
        }),
        left: Object.freeze({
          id: 'left',
          x: 350,
          y: 264,
          width: 22,
          height: 236,
          direction: 'up',
        }),
        right: Object.freeze({
          id: 'right',
          x: 908,
          y: 264,
          width: 22,
          height: 236,
          direction: 'down',
        }),
      }),
      LEVEL_SETTINGS: Object.freeze({
        1: Object.freeze({
          tracks: Object.freeze(['upper', 'lower']),
          speed: 58,
          componentsPerTrack: 2,
          reversalInterval: 3,
        }),
        2: Object.freeze({
          tracks: Object.freeze(['upper', 'lower', 'left']),
          speed: 68,
          componentsPerTrack: 2,
          reversalInterval: 3,
        }),
        3: Object.freeze({
          tracks: Object.freeze(['upper', 'right', 'lower', 'left']),
          speed: 76,
          componentsPerTrack: 3,
          reversalInterval: 3,
        }),
        4: Object.freeze({
          tracks: Object.freeze(['upper', 'right', 'lower', 'left']),
          speed: 86,
          componentsPerTrack: 3,
          reversalInterval: 3,
        }),
        5: Object.freeze({
          tracks: Object.freeze(['upper', 'right', 'lower', 'left']),
          speed: 98,
          componentsPerTrack: 4,
          reversalInterval: 3,
        }),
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
