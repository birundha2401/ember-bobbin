(function (global) {
  'use strict';

  const EmberBobbin = (global.EmberBobbin = global.EmberBobbin || {});

  /**
   * Clamps a numeric value to [min, max].
   * @param {number} value
   * @param {number} min
   * @param {number} max
   * @returns {number}
   */
  function clamp(value, min, max) {
    return Math.min(max, Math.max(min, value));
  }

  /**
   * Two-node cinder-hearth bobbin mechanism rendered inside the Forge Workbay.
   * Supports tensioned thread winding around alternating nodes, animated thread
   * wrapping, visual tension & progress displays, and invalid sequence guards,
   * without spool depletion.
   */
  class CinderHearthBobbin {
    /**
     * @param {object} config
     * @param {{ level?: number, seamPattern?: object }} [options]
     */
    constructor(config, options = {}) {
      this.config = config;
      this.palette = config.PALETTE;
      this.fonts = config.FONTS;
      this.playableArea = config.PLAYABLE_AREA;
      this.bobbinCfg = config.BOBBIN;

      const initialLevel = options.level || 1;
      this.nodes = this._buildNodesForLevel(initialLevel);

      this.seamPattern =
        options.seamPattern ||
        new EmberBobbin.SeamPatternSystem({
          validNodeIds: this.nodes.map((n) => n.id),
          level: initialLevel,
        });

      this.threadSpool =
        options.threadSpool ||
        new EmberBobbin.ThreadSpoolSystem(config.SPOOL, {
          level: initialLevel,
          capacity: options.spoolCapacity,
        });

      this.tensionSystem =
        options.threadTension ||
        new EmberBobbin.ThreadTensionSystem(config.TENSION, {
          level: initialLevel,
          overrides: options.tensionOverrides,
        });

      this.onValidActivation =
        typeof options.onValidActivation === 'function' ? options.onValidActivation : null;
      this.onNodeSelect =
        typeof options.onNodeSelect === 'function' ? options.onNodeSelect : null;
      this.onThreadSnap =
        typeof options.onThreadSnap === 'function' ? options.onThreadSnap : null;
      this.onInvalidAction =
        typeof options.onInvalidAction === 'function' ? options.onInvalidAction : null;
      this.hazardPenaltyTimer = 0;

      // Core thread-winding state variables
      this.threadTension = this.tensionSystem.tension;
      this.targetTension = this.tensionSystem.settings.baseTension;
      this.windingProgress = 0;
      this.totalValidWraps = 0;
      this.completedCycles = 0;
      this.totalRevolutions = 0;
      this.expectedNodeId = this.seamPattern.getCurrentTargetNodeId();
      this.isValidWinding = false;

      // Player selection & input state
      this.hoveredNodeId = null;
      this.selectedNodeId = this.nodes[0].id;
      this.activeNodeId = null;
      this.isInteracting = false;
      this.isMouseWinding = false;
      this.isKeyboardWinding = false;
      this._heldWindKeys = new Set();
      this._lastDragAngle = null;
      this._dragAngularDelta = 0;
      this._reverseDragAccum = 0;
      this._awaitingNodeSwitch = false;

      // Invalid sequence visual feedback
      this.invalidNodeId = null;
      this.invalidTimer = 0;
      this.lastInvalidReason = null;
      this._threadFlowPhase = 0;
    }

    /**
     * Builds the configured bobbin nodes for a level (2 nodes on Level 1, 3 nodes on Levels 2..5).
     * @param {number} level
     * @returns {Array<object>}
     */
    _buildNodesForLevel(level) {
      const clamped = Math.min(5, Math.max(1, Math.floor(Number(level) || 1)));
      const layouts = this.bobbinCfg.LEVEL_LAYOUTS || {};
      const layout = layouts[clamped] || layouts[2] || layouts[1];
      if (Array.isArray(layout) && layout.length > 0) {
        return layout.map((spec, idx) => this._createNode(spec, idx === 0));
      }

      const cx = this.playableArea.x + this.playableArea.width * 0.5;
      const cy = this.playableArea.y + this.playableArea.height * 0.5 + this.bobbinCfg.NODE_OFFSET_Y;
      return [
        this._createNode({ id: 'cinder', label: 'CINDER NODE', x: cx + this.bobbinCfg.NODE_A_OFFSET_X, y: cy, initialRotation: 0 }, true),
        this._createNode({ id: 'hearth', label: 'HEARTH NODE', x: cx + this.bobbinCfg.NODE_B_OFFSET_X, y: cy, initialRotation: Math.PI / 6 }, false),
      ];
    }

    /**
     * Creates a bobbin node state object from a layout specification.
     * @param {object} spec
     * @param {boolean} isInitialSelected
     * @returns {object}
     */
    _createNode(spec, isInitialSelected = false) {
      return {
        id: spec.id,
        label: spec.label,
        x: spec.x,
        y: spec.y,
        outerRadius: spec.outerRadius || this.bobbinCfg.OUTER_RADIUS,
        windingRadius: spec.windingRadius || this.bobbinCfg.WINDING_RADIUS,
        coreRadius: spec.coreRadius || this.bobbinCfg.CORE_RADIUS,
        hitRadius: spec.hitRadius || this.bobbinCfg.HIT_RADIUS,
        initialRotation: spec.initialRotation || 0,
        rotation: spec.initialRotation || 0,
        angularVelocity: this.bobbinCfg.BASE_ANGULAR_VELOCITY,
        wrapProgress: 0,
        completedWraps: 0,
        wrapFlash: 0,
        hoverAmount: 0,
        selectedAmount: isInitialSelected ? 1 : 0,
        activeAmount: 0,
      };
    }

    /**
     * Loads a target seam pattern (by level number 1..5 or pattern object),
     * configures matching multi-node layout, spool capacity, and tension settings.
     * @param {number | { level?: number, name?: string, sequence: string[] }} patternOrLevel
     * @param {number} [customCapacity]
     * @param {object} [tensionOverrides]
     */
    loadSeamPattern(patternOrLevel, customCapacity, tensionOverrides) {
      const targetLevel =
        typeof patternOrLevel === 'number'
          ? patternOrLevel
          : (patternOrLevel && patternOrLevel.level) || 1;

      this.nodes = this._buildNodesForLevel(targetLevel);
      this.seamPattern.setValidNodeIds(this.nodes.map((n) => n.id));

      if (typeof patternOrLevel === 'number') {
        this.seamPattern.loadLevelPattern(patternOrLevel);
        this.threadSpool.configureForLevel(patternOrLevel, customCapacity);
        this.tensionSystem.configureForLevel(patternOrLevel, tensionOverrides);
      } else {
        this.seamPattern.setPattern(patternOrLevel);
        this.threadSpool.configureForLevel(targetLevel, customCapacity);
        this.tensionSystem.configureForLevel(targetLevel, tensionOverrides);
      }
      this.reset();
    }

    /**
     * Configures spool capacity directly for a level (1..5) or custom cap.
     * @param {number} level
     * @param {number} [customCapacity]
     */
    configureSpoolForLevel(level, customCapacity) {
      this.threadSpool.configureForLevel(level, customCapacity);
    }

    /**
     * Configures tension parameters directly for a level (1..5) with optional overrides.
     * @param {number} level
     * @param {object} [overrides]
     */
    configureTensionForLevel(level, overrides) {
      this.tensionSystem.configureForLevel(level, overrides);
      this.threadTension = this.tensionSystem.tension;
    }

    /**
     * Resets mechanism state, pattern progress, spool supply, tension, and transient flags.
     */
    reset() {
      this.seamPattern.reset();
      this.threadSpool.reset();
      this.tensionSystem.reset();
      this.threadTension = this.tensionSystem.tension;
      this.targetTension = this.tensionSystem.settings.baseTension;
      this.windingProgress = 0;
      this.totalValidWraps = 0;
      this.completedCycles = 0;
      this.totalRevolutions = 0;
      this.expectedNodeId = this.seamPattern.getCurrentTargetNodeId();
      this.selectedNodeId = this.nodes[0].id;
      this.isValidWinding = false;
      this.invalidNodeId = null;
      this.invalidTimer = 0;
      this.lastInvalidReason = null;
      this.hazardPenaltyTimer = 0;
      this._threadFlowPhase = 0;

      for (const node of this.nodes) {
        node.rotation = node.initialRotation || 0;
        node.angularVelocity = this.bobbinCfg.BASE_ANGULAR_VELOCITY;
        node.wrapProgress = 0;
        node.completedWraps = 0;
        node.wrapFlash = 0;
        node.hoverAmount = 0;
        node.selectedAmount = node.id === this.selectedNodeId ? 1 : 0;
        node.activeAmount = 0;
      }

      this.cancelInput();
    }

    /**
     * Clears active pointer/keyboard winding state while preserving valid selection.
     */
    cancelInput() {
      this.hoveredNodeId = null;
      this.activeNodeId = null;
      this.isInteracting = false;
      this.isValidWinding = false;
      this.isMouseWinding = false;
      this.isKeyboardWinding = false;
      this._heldWindKeys.clear();
      this._lastDragAngle = null;
      this._dragAngularDelta = 0;
      this._reverseDragAccum = 0;
      this._awaitingNodeSwitch = false;
      this.targetTension = this.tensionSystem.settings.baseTension;
    }

    /**
     * Validates and selects a bobbin node by ID.
     * Rejects invalid/unknown node IDs or selection switches mid-drag.
     * @param {string} nodeId
     * @returns {boolean} True if selection is valid and applied.
     */
    selectNode(nodeId) {
      if (typeof nodeId !== 'string' || !nodeId) return false;
      const targetNode = this._getNodeById(nodeId);
      if (!targetNode) return false;
      if (this.isMouseWinding && this.activeNodeId && this.activeNodeId !== nodeId) {
        return false;
      }

      const changed = this.selectedNodeId !== targetNode.id;
      if (changed) {
        this._awaitingNodeSwitch = false;
      }
      this.selectedNodeId = targetNode.id;
      this._syncInteractionState();
      if (changed && this.onNodeSelect) {
        this.onNodeSelect(targetNode.id);
      }
      return true;
    }

    /**
     * Validates and selects a bobbin node by index.
     * @param {number} index
     * @returns {boolean}
     */
    selectNodeByIndex(index) {
      if (!Number.isInteger(index) || index < 0 || index >= this.nodes.length) {
        return false;
      }
      return this.selectNode(this.nodes[index].id);
    }

    /**
     * Toggles selection to the next valid bobbin node.
     * @returns {boolean}
     */
    cycleSelectedNode() {
      const currentIdx = this.nodes.findIndex((n) => n.id === this.selectedNodeId);
      const nextIdx = currentIdx < 0 ? 0 : (currentIdx + 1) % this.nodes.length;
      return this.selectNodeByIndex(nextIdx);
    }

    /**
     * Normalizes supported keyboard winding key identifiers.
     * @param {KeyboardEvent} event
     * @returns {string | null}
     */
    _getWindKeyId(event) {
      const code = event.code || '';
      const key = event.key || '';
      if (code === 'Space' || key === ' ' || key === 'Spacebar') return 'Space';
      if (code === 'KeyW' || key === 'w' || key === 'W') return 'KeyW';
      if (code === 'ArrowUp' || key === 'ArrowUp') return 'ArrowUp';
      return null;
    }

    /**
     * Handles keyboard node selection and hold-to-wind input.
     * @param {KeyboardEvent} event
     * @returns {boolean} True if handled by bobbin controls.
     */
    onKeyDown(event) {
      const code = event.code || '';
      const key = event.key || '';

      if (!event.repeat) {
        if (key === '1' || code === 'Digit1') {
          if (typeof event.preventDefault === 'function') event.preventDefault();
          this.selectNodeByIndex(0);
          return true;
        }
        if (key === '2' || code === 'Digit2') {
          if (typeof event.preventDefault === 'function') event.preventDefault();
          this.selectNodeByIndex(1);
          return true;
        }
        if (key === '3' || code === 'Digit3') {
          if (typeof event.preventDefault === 'function') event.preventDefault();
          this.selectNodeByIndex(2);
          return true;
        }
        if (key === '4' || code === 'Digit4') {
          if (typeof event.preventDefault === 'function') event.preventDefault();
          this.selectNodeByIndex(3);
          return true;
        }
        if (code === 'ArrowLeft' || key === 'ArrowLeft' || code === 'KeyA' || key === 'a' || key === 'A') {
          if (typeof event.preventDefault === 'function') event.preventDefault();
          if (this.nodes.length <= 2) {
            this.selectNodeByIndex(0);
          } else {
            const idx = this.nodes.findIndex((n) => n.id === this.selectedNodeId);
            this.selectNodeByIndex(idx <= 0 ? this.nodes.length - 1 : idx - 1);
          }
          return true;
        }
        if (code === 'ArrowRight' || key === 'ArrowRight' || code === 'KeyD' || key === 'd' || key === 'D') {
          if (typeof event.preventDefault === 'function') event.preventDefault();
          if (this.nodes.length <= 2) {
            this.selectNodeByIndex(1);
          } else {
            this.cycleSelectedNode();
          }
          return true;
        }
        if (code === 'Tab' || key === 'Tab') {
          if (typeof event.preventDefault === 'function') event.preventDefault();
          this.cycleSelectedNode();
          return true;
        }
      }

      const windKey = this._getWindKeyId(event);
      if (windKey) {
        if (typeof event.preventDefault === 'function') event.preventDefault();
        if (!this.selectedNodeId || !this._getNodeById(this.selectedNodeId)) {
          return false;
        }

        const isNewPress = !this._heldWindKeys.has(windKey) && !event.repeat;
        this._heldWindKeys.add(windKey);

        if (isNewPress) {
          if (this.tensionSystem.isSnapped) {
            this._triggerInvalidSequence(this.selectedNodeId, 'RE-THREADING');
          } else if (this.threadSpool.isEmpty()) {
            this.threadSpool.notifyEmptyAttempt();
            this._triggerInvalidSequence(this.selectedNodeId, 'SPOOL EMPTY');
          } else {
            const check = this.seamPattern.validateActivation(this.selectedNodeId);
            if (!check.valid) {
              this._triggerInvalidSequence(this.selectedNodeId, check.reason);
            }
          }
        }

        this._syncInteractionState();
        return true;
      }

      return false;
    }

    /**
     * Releases keyboard winding keys cleanly.
     * @param {KeyboardEvent} event
     * @returns {boolean}
     */
    onKeyUp(event) {
      const windKey = this._getWindKeyId(event);
      if (!windKey) return false;

      this._heldWindKeys.delete(windKey);
      if (this._heldWindKeys.size === 0 && !this.isMouseWinding) {
        this._awaitingNodeSwitch = false;
      }
      this._syncInteractionState();
      return true;
    }

    /**
     * Records an invalid winding sequence attempt without advancing winding progress.
     * @param {string} nodeId
     * @param {string} reason
     */
    _triggerInvalidSequence(nodeId, reason) {
      this.invalidNodeId = nodeId;
      this.invalidTimer = 0.75;
      this.lastInvalidReason = reason;
      this.seamPattern.reportInvalid(nodeId, reason);
      if (reason !== 'THREAD SNAPPED' && this.onInvalidAction) {
        this.onInvalidAction(reason);
      }
    }

    /**
     * Reconciles mouse, keyboard, and sequence validation into active winding flags.
     */
    _syncInteractionState() {
      this.isKeyboardWinding = this._heldWindKeys.size > 0 && Boolean(this._getNodeById(this.selectedNodeId));
      this.isInteracting = this.isMouseWinding || this.isKeyboardWinding;

      if (this.isMouseWinding && this.selectedNodeId) {
        this.activeNodeId = this.selectedNodeId;
      } else if (this.isKeyboardWinding && this.selectedNodeId) {
        this.activeNodeId = this.selectedNodeId;
      } else {
        this.activeNodeId = null;
      }

      const validation = this.activeNodeId
        ? this.seamPattern.validateActivation(this.activeNodeId)
        : { valid: false };

      const spoolReady = this.threadSpool.canWind();
      const tensionReady = this.tensionSystem.canWind();
      this.expectedNodeId = this.seamPattern.getCurrentTargetNodeId();
      this.isValidWinding =
        this.isInteracting &&
        !this._awaitingNodeSwitch &&
        spoolReady &&
        tensionReady &&
        validation.valid;

      if (!spoolReady || !tensionReady) {
        this.targetTension = 0;
      } else {
        this.targetTension = this.isValidWinding
          ? this.tensionSystem.settings.safeMax
          : this.tensionSystem.settings.baseTension;
      }
    }

    /**
     * Finds the bobbin node at logical pointer coordinates, if any.
     * @param {number} x
     * @param {number} y
     * @returns {object | null}
     */
    hitTestNode(x, y) {
      if (!Number.isFinite(x) || !Number.isFinite(y)) return null;
      for (const node of this.nodes) {
        const dx = x - node.x;
        const dy = y - node.y;
        if (dx * dx + dy * dy <= node.hitRadius * node.hitRadius) {
          return node;
        }
      }
      return null;
    }

    /**
     * Updates hover/drag tracking for mouse node selection and forward rotary winding.
     * @param {number} x
     * @param {number} y
     * @returns {string} Desired CSS cursor.
     */
    onPointerMove(x, y) {
      if (this.isMouseWinding && this.activeNodeId) {
        const activeNode = this._getNodeById(this.activeNodeId);
        if (activeNode) {
          const angle = Math.atan2(y - activeNode.y, x - activeNode.x);
          if (this._lastDragAngle !== null) {
            let delta = angle - this._lastDragAngle;
            if (delta > Math.PI) delta -= Math.PI * 2;
            if (delta < -Math.PI) delta += Math.PI * 2;

            if (delta > 0) {
              this._dragAngularDelta += delta;
              this._reverseDragAccum = Math.max(0, this._reverseDragAccum - delta);
            } else if (delta < -0.02) {
              // Prevent backward/reverse winding sequences
              this._reverseDragAccum += Math.abs(delta);
              if (this._reverseDragAccum > 0.35) {
                this._triggerInvalidSequence(activeNode.id, 'WIND FORWARD');
                this._reverseDragAccum = 0;
              }
            }
          }
          this._lastDragAngle = angle;
          return 'grabbing';
        }
      }

      const hit = this.hitTestNode(x, y);
      this.hoveredNodeId = hit ? hit.id : null;
      return hit ? 'grab' : 'default';
    }

    /**
     * Selects a valid bobbin node and begins mouse winding if it matches the sequence.
     * Ignores clicks outside valid node bounds.
     * @param {number} x
     * @param {number} y
     * @returns {boolean} True if a valid node was clicked.
     */
    onPointerDown(x, y) {
      const hit = this.hitTestNode(x, y);
      if (!hit) return false;

      const changed = this.selectedNodeId !== hit.id;
      if (changed) {
        this._awaitingNodeSwitch = false;
      }

      this.hoveredNodeId = hit.id;
      this.selectedNodeId = hit.id;
      this.activeNodeId = hit.id;
      this.isMouseWinding = true;
      this._lastDragAngle = Math.atan2(y - hit.y, x - hit.x);
      this._dragAngularDelta = 0;
      this._reverseDragAccum = 0;

      if (changed && this.onNodeSelect) {
        this.onNodeSelect(hit.id);
      }

      if (this.tensionSystem.isSnapped) {
        this._triggerInvalidSequence(hit.id, 'RE-THREADING');
      } else if (this.threadSpool.isEmpty()) {
        this.threadSpool.notifyEmptyAttempt();
        this._triggerInvalidSequence(hit.id, 'SPOOL EMPTY');
      } else {
        const check = this.seamPattern.validateActivation(hit.id);
        if (!check.valid) {
          this._triggerInvalidSequence(hit.id, check.reason);
        }
      }

      this._syncInteractionState();
      return true;
    }

    /**
     * Ends active mouse winding while keeping the selected node chosen.
     * @param {number} x
     * @param {number} y
     * @returns {boolean} True if mouse interaction ended.
     */
    onPointerUp(x, y) {
      if (!this.isMouseWinding) return false;

      this.isMouseWinding = false;
      this._lastDragAngle = null;
      this._reverseDragAccum = 0;
      if (this._heldWindKeys.size === 0) {
        this._awaitingNodeSwitch = false;
      }
      this._syncInteractionState();

      const hit = this.hitTestNode(x, y);
      this.hoveredNodeId = hit ? hit.id : null;
      return true;
    }

    /**
     * Applies tension and spool wear penalties when the player enters an active charcoal draft.
     * @param {number} tensionPenalty
     * @param {number} spoolPenalty
     */
    applyHazardPenalty(tensionPenalty, spoolPenalty) {
      this.hazardPenaltyTimer = 0.25;

      if (tensionPenalty > 0 && this.tensionSystem.canWind() && !this.threadSpool.isEmpty()) {
        this.tensionSystem.tension = clamp(this.tensionSystem.tension + tensionPenalty, 0, 1);
        this.threadTension = this.tensionSystem.tension;

        if (this.tensionSystem.tension >= this.tensionSystem.settings.snapLimit) {
          const snapCenterX = (this.nodes[0].x + this.nodes[1].x) * 0.5;
          const snapCenterY = (this.nodes[0].y + this.nodes[1].y) * 0.5;
          this.tensionSystem.triggerSnap(snapCenterX, snapCenterY);
          this.threadTension = 0;
          for (const node of this.nodes) {
            node.wrapProgress = 0;
          }
          this._triggerInvalidSequence(this.activeNodeId || this.selectedNodeId, 'THREAD SNAPPED');
          if (this.onThreadSnap) {
            this.onThreadSnap();
          }
          this._syncInteractionState();
        }
      }

      if (spoolPenalty > 0 && this.threadSpool.canWind()) {
        const drainResult = this.threadSpool.consume(spoolPenalty);
        if (drainResult.justEmptied) {
          this._triggerInvalidSequence(this.activeNodeId || this.selectedNodeId, 'SPOOL EMPTY');
          this._syncInteractionState();
        }
      }
    }

    /**
     * Sets target thread tension in [0, 1] for external systems.
     * @param {number} value
     */
    setTargetTension(value) {
      this.targetTension = clamp(value, 0, this.bobbinCfg.MAX_TENSION);
    }

    /**
     * Adds an angular velocity impulse to both coupled bobbin nodes.
     * @param {number} impulse Radians per second.
     */
    applyAngularImpulse(impulse) {
      for (const node of this.nodes) {
        node.angularVelocity = clamp(node.angularVelocity + impulse, 0, 8);
      }
    }

    /**
     * Returns a snapshot of the mechanism's current state variables.
     * @returns {object}
     */
    getState() {
      return {
        threadTension: this.threadTension,
        windingProgress: this.windingProgress,
        totalValidWraps: this.totalValidWraps,
        completedCycles: this.completedCycles,
        totalRevolutions: this.totalRevolutions,
        expectedNodeId: this.expectedNodeId,
        isValidWinding: this.isValidWinding,
        isInteracting: this.isInteracting,
        isMouseWinding: this.isMouseWinding,
        isKeyboardWinding: this.isKeyboardWinding,
        hoveredNodeId: this.hoveredNodeId,
        selectedNodeId: this.selectedNodeId,
        activeNodeId: this.activeNodeId,
        invalidNodeId: this.invalidNodeId,
        lastInvalidReason: this.lastInvalidReason,
        seamPattern: this.seamPattern.getState(),
        threadSpool: this.threadSpool.getState(),
        tensionSystem: this.tensionSystem.getState(this.threadSpool.isEmpty()),
        nodes: this.nodes.map((n) => ({
          id: n.id,
          rotation: n.rotation,
          angularVelocity: n.angularVelocity,
          wrapProgress: n.wrapProgress,
          completedWraps: n.completedWraps,
        })),
      };
    }

    /**
     * @param {string} id
     * @returns {object | undefined}
     */
    _getNodeById(id) {
      return this.nodes.find((node) => node.id === id);
    }

    /**
     * Returns the current visual coil radius for a node based on remaining spool supply.
     * @param {object} node
     * @returns {number}
     */
    _getEffectiveWindingRadius(node) {
      const ratio = this.threadSpool.getVisualRatio();
      return node.coreRadius + (node.windingRadius - node.coreRadius) * ratio;
    }

    /**
     * Advances bobbin rotation, animated thread wrapping, spool depletion, tension,
     * and valid winding progress.
     * @param {number} dt
     */
    update(dt) {
      this.seamPattern.update(dt);
      this._syncInteractionState();

      if (this.hazardPenaltyTimer > 0) {
        this.hazardPenaltyTimer = Math.max(0, this.hazardPenaltyTimer - dt);
      }

      if (this.invalidTimer > 0) {
        this.invalidTimer = Math.max(0, this.invalidTimer - dt);
        if (this.invalidTimer === 0) {
          this.invalidNodeId = null;
          this.lastInvalidReason = null;
        }
      }

      const dragStep = this._dragAngularDelta;
      this._dragAngularDelta = 0;

      const snapCenterX = (this.nodes[0].x + this.nodes[1].x) * 0.5;
      const snapCenterY = (this.nodes[0].y + this.nodes[1].y) * 0.5;
      const tensionResult = this.tensionSystem.update(dt, {
        isWinding: this.isValidWinding,
        dragStep,
        isSpoolEmpty: this.threadSpool.isEmpty(),
        snapCenterX,
        snapCenterY,
      });
      this.threadTension = this.tensionSystem.tension;

      if (tensionResult.snappedNow) {
        for (const node of this.nodes) {
          node.wrapProgress = 0;
        }
        this.windingProgress = this.seamPattern.getProgress(0);
        this._triggerInvalidSequence(this.activeNodeId || this.selectedNodeId, 'THREAD SNAPPED');
        if (this.onThreadSnap) {
          this.onThreadSnap();
        }
        this._syncInteractionState();
      } else if (tensionResult.recoveredNow) {
        if (this.lastInvalidReason === 'THREAD SNAPPED' || this.lastInvalidReason === 'RE-THREADING') {
          this.invalidTimer = 0;
          this.invalidNodeId = null;
          this.lastInvalidReason = null;
        }
        if (this.isInteracting) {
          this._awaitingNodeSwitch = true;
        }
        this._syncInteractionState();
      }

      const targetVelocity =
        this.threadSpool.isEmpty() || this.tensionSystem.isSnapped
          ? 0
          : this.isValidWinding
            ? this.bobbinCfg.INTERACT_ANGULAR_VELOCITY
            : this.bobbinCfg.BASE_ANGULAR_VELOCITY;

      for (const node of this.nodes) {
        const isHovered = this.hoveredNodeId === node.id;
        const isSelected = this.selectedNodeId === node.id;
        const isActive = this.activeNodeId === node.id && this.isValidWinding;

        node.hoverAmount += ((isHovered || isActive ? 1 : 0) - node.hoverAmount) * Math.min(1, dt * 12);
        node.selectedAmount += ((isSelected ? 1 : 0) - node.selectedAmount) * Math.min(1, dt * 12);
        node.activeAmount += ((isActive ? 1 : 0) - node.activeAmount) * Math.min(1, dt * 14);
        node.wrapFlash = Math.max(0, node.wrapFlash - dt * 2.2);

        node.angularVelocity += (targetVelocity - node.angularVelocity) * Math.min(1, dt * 7);

        const validDragRotation = this.isValidWinding ? dragStep * 0.75 : 0;
        node.rotation += node.angularVelocity * dt + validDragRotation;
      }

      let drainedThisFrame = false;

      // Advance animated thread wrapping, SeamPatternSystem, and spool depletion ONLY on valid intact activations
      if (this.isValidWinding && this.activeNodeId && this.threadSpool.canWind() && this.tensionSystem.canWind()) {
        const activeNode = this._getNodeById(this.activeNodeId);
        if (activeNode) {
          const mods = this.tensionSystem.getModifiers();
          const rawWrapDelta =
            this.bobbinCfg.WRAP_SPEED * dt + (dragStep > 0 ? dragStep / (Math.PI * 2) : 0);
          const wrapDelta = rawWrapDelta * mods.speedScale;

          const drainResult = this.threadSpool.consume(
            rawWrapDelta * this.threadSpool.consumptionPerWrap * mods.wearScale
          );
          drainedThisFrame = drainResult.consumed > 0;

          if (drainedThisFrame && Math.random() < 0.35) {
            this.threadSpool.emitDrainSpark(
              activeNode.x,
              activeNode.y,
              this._getEffectiveWindingRadius(activeNode)
            );
          }

          const nextWrap = activeNode.wrapProgress + wrapDelta;
          const completedOnLastThread = nextWrap >= 1 && drainResult.consumed > 0;

          if (drainResult.empty && !completedOnLastThread) {
            activeNode.wrapProgress = 0;
            this.windingProgress = this.seamPattern.getProgress(0);
            if (drainResult.justEmptied) {
              this._triggerInvalidSequence(activeNode.id, 'SPOOL EMPTY');
            }
            this._syncInteractionState();
          } else {
            if (nextWrap >= 1) {
              activeNode.wrapProgress = 0;
              activeNode.completedWraps += 1;
              activeNode.wrapFlash = 1;
              this.totalValidWraps += 1;

              const stepResult = this.seamPattern.recordStep(activeNode.id);
              this.expectedNodeId = stepResult.nextExpectedNodeId;
              this.windingProgress = this.seamPattern.getProgress(0);

              if (stepResult.patternComplete) {
                this.completedCycles += 1;
              }

              if (this.onValidActivation) {
                this.onValidActivation(stepResult);
              }

              if (!stepResult.patternComplete && drainResult.empty) {
                this._triggerInvalidSequence(activeNode.id, 'SPOOL EMPTY');
                this._syncInteractionState();
              } else {
                // Require a deliberate switch or fresh press before starting the next section
                this._awaitingNodeSwitch = true;
                this._syncInteractionState();
              }
            } else {
              activeNode.wrapProgress = nextWrap;
              this.windingProgress = this.seamPattern.getProgress(nextWrap);
            }
          }
        }
      } else {
        this.windingProgress = this.seamPattern.getProgress(0);
      }

      this.threadSpool.update(dt, drainedThisFrame);

      // Visual flow along connecting thread filaments & cumulative mechanical rotation
      const flowSpeed =
        this.threadSpool.isEmpty() || this.tensionSystem.isSnapped
          ? 0
          : this.isValidWinding
            ? 0.95
            : 0.14;
      this._threadFlowPhase = (this._threadFlowPhase + flowSpeed * dt) % 1;
      const avgVelocity =
        this.nodes.reduce((sum, n) => sum + n.angularVelocity, 0) / Math.max(1, this.nodes.length);
      const meanDeltaRotation =
        avgVelocity * dt + (this.isValidWinding ? dragStep * 0.75 : 0);
      this.totalRevolutions += Math.abs(meanDeltaRotation) / (Math.PI * 2);
    }

    /**
     * Renders gauges, target seam pattern strip, mounting brackets, thread paths,
     * rotating & depleting bobbin nodes, and unobtrusive controls legend.
     * @param {CanvasRenderingContext2D} ctx
     * @param {number} elapsed
     */
    render(ctx, elapsed) {
      this._drawMechanismHud(ctx, elapsed);
      this._drawSeamPatternStrip(ctx, elapsed);
      this._drawSupportBridge(ctx);
      this._drawThreadPaths(ctx, elapsed);

      for (let i = 0; i < this.nodes.length; i++) {
        this._drawBobbinNode(ctx, this.nodes[i], elapsed, i);
      }

      this.threadSpool.renderParticles(ctx);
      this.tensionSystem.renderParticles(ctx);
      this._drawControlHint(ctx);
    }

    /**
     * Displays live Thread Tension, Thread Spool supply/status, and Winding Progress meters.
     * @param {CanvasRenderingContext2D} ctx
     * @param {number} elapsed
     */
    _drawMechanismHud(ctx, elapsed) {
      const { x, y, width } = this.playableArea;
      const cx = x + width * 0.5;
      const panelW = 548;
      const panelH = 56;
      const panelX = cx - panelW * 0.5;
      const panelY = y + 10;

      ctx.save();

      EmberBobbin.ForgePrimitives.traceChamferedRect(ctx, panelX, panelY, panelW, panelH, 7);
      ctx.fillStyle = 'rgba(16, 10, 8, 0.9)';
      ctx.fill();
      ctx.strokeStyle =
        this.threadSpool.emptyAlertTimer > 0
          ? 'rgba(255, 86, 58, 0.85)'
          : 'rgba(216, 155, 75, 0.3)';
      ctx.lineWidth = this.threadSpool.emptyAlertTimer > 0 ? 1.6 : 1.2;
      ctx.stroke();

      const meterW = 160;
      const gap = 16;
      const startX = panelX + 18;
      const labelY = panelY + 16;
      const barY = panelY + 33;
      const barH = 12;

      this._drawTensionMeter(ctx, startX, labelY, barY, meterW, barH, elapsed);
      this._drawSpoolMeter(ctx, startX + meterW + gap, labelY, barY, meterW, barH, elapsed);
      this._drawProgressMeter(ctx, startX + (meterW + gap) * 2, labelY, barY, meterW, barH);

      ctx.restore();
    }

    /**
     * Draws the Thread Tension bar with optimal sweet-spot band and status readout.
     * @param {CanvasRenderingContext2D} ctx
     * @param {number} x
     * @param {number} labelY
     * @param {number} barY
     * @param {number} w
     * @param {number} h
     * @param {number} elapsed
     */
    /**
     * Displays live Thread Tension with safe range, excessive danger zone, snap limit,
     * and post-snap recovery bar.
     * @param {CanvasRenderingContext2D} ctx
     * @param {number} x
     * @param {number} labelY
     * @param {number} barY
     * @param {number} w
     * @param {number} h
     * @param {number} elapsed
     */
    _drawTensionMeter(ctx, x, labelY, barY, w, h, elapsed) {
      const ts = this.tensionSystem;
      const { safeMin, safeMax, snapLimit } = ts.settings;
      const tension = ts.tension;
      const status = ts.getStatus(this.threadSpool.isEmpty());

      let statusColor = this.palette.ashText;
      if (status === 'SNAPPED') {
        statusColor = '#ff5f42';
      } else if (status === 'EXCESS') {
        const warnPulse = 0.65 + 0.35 * Math.sin(elapsed * 14);
        statusColor = `rgba(255, 102, 54, ${warnPulse.toFixed(3)})`;
      } else if (status === 'SAFE') {
        statusColor = this.palette.emberCore;
      }

      ctx.font = `600 10px ${this.fonts.UI}`;
      ctx.textBaseline = 'middle';
      ctx.textAlign = 'left';
      ctx.fillStyle = this.palette.ivoryText;
      ctx.fillText('TENSION', x, labelY);

      ctx.textAlign = 'right';
      ctx.fillStyle = statusColor;
      const rightText =
        status === 'SNAPPED'
          ? `SNAPPED ${Math.round(ts.getRecoveryProgress() * 100)}%`
          : status === 'NONE'
            ? 'EMPTY 0%'
            : `${status} ${Math.round(tension * 100)}%`;
      ctx.fillText(rightText, x + w, labelY);

      // Track background
      ctx.fillStyle = '#120b09';
      ctx.fillRect(x, barY, w, h);

      if (ts.isSnapped) {
        // Post-snap re-threading recovery fill bar
        const recW = Math.max(0, Math.min(w, w * ts.getRecoveryProgress()));
        ctx.fillStyle = 'rgba(255, 92, 62, 0.22)';
        ctx.fillRect(x + 1, barY + 1, w - 2, h - 2);
        ctx.fillStyle = '#ff8a3d';
        ctx.fillRect(x + 1, barY + 1, Math.max(0, recW - 2), h - 2);
      } else {
        // Safe tension range band [safeMin..safeMax]
        ctx.fillStyle = 'rgba(216, 155, 75, 0.24)';
        ctx.fillRect(x + w * safeMin, barY + 1, w * (safeMax - safeMin), h - 2);

        // Excessive danger zone band [safeMax..snapLimit]
        ctx.fillStyle = 'rgba(255, 72, 42, 0.2)';
        ctx.fillRect(x + w * safeMax, barY + 1, w * (snapLimit - safeMax), h - 2);

        // Tension fill bar
        const fillW = Math.max(0, Math.min(w, w * tension));
        const barGrad = ctx.createLinearGradient(x, barY, x + w, barY);
        barGrad.addColorStop(0, '#9e320b');
        barGrad.addColorStop(0.55, '#ff8e28');
        barGrad.addColorStop(0.82, '#fff0b2');
        barGrad.addColorStop(1, '#ff4d2e');
        ctx.fillStyle = barGrad;
        ctx.fillRect(x + 1, barY + 1, Math.max(0, fillW - 2), h - 2);

        // Safe zone & snap limit marker lines
        ctx.fillStyle = 'rgba(255, 222, 150, 0.55)';
        ctx.fillRect(x + w * safeMin, barY, 1, h);
        ctx.fillRect(x + w * safeMax, barY, 1, h);
        ctx.fillStyle = 'rgba(255, 86, 58, 0.9)';
        ctx.fillRect(x + w * snapLimit - 1, barY - 1, 2, h + 2);

        // Live needle marker
        const markerX = x + fillW;
        const pulse = 0.85 + 0.15 * Math.sin(elapsed * 8);
        ctx.fillStyle = `rgba(255, 244, 198, ${pulse.toFixed(2)})`;
        ctx.fillRect(markerX - 1.5, barY - 2, 3, h + 4);
      }

      ctx.strokeStyle =
        status === 'SNAPPED' || status === 'EXCESS'
          ? 'rgba(255, 92, 62, 0.78)'
          : 'rgba(185, 174, 164, 0.32)';
      ctx.lineWidth = 1;
      ctx.strokeRect(x, barY, w, h);
    }

    /**
     * Draws the Thread Spool remaining supply meter, quantity readout, and status.
     * @param {CanvasRenderingContext2D} ctx
     * @param {number} x
     * @param {number} labelY
     * @param {number} barY
     * @param {number} w
     * @param {number} h
     * @param {number} elapsed
     */
    _drawSpoolMeter(ctx, x, labelY, barY, w, h, elapsed) {
      const spool = this.threadSpool;
      const status = spool.getStatus();
      const visualRatio = spool.getVisualRatio();
      const remDisplay = Math.ceil(spool.remainingThread);
      const maxDisplay = Math.round(spool.maxCapacity);

      let statusColor = this.palette.goldTrim;
      if (status === 'EMPTY') {
        statusColor = '#ff5f42';
      } else if (status === 'LOW') {
        const lowPulse = 0.65 + 0.35 * Math.sin(elapsed * 7);
        statusColor = `rgba(255, 118, 56, ${lowPulse.toFixed(3)})`;
      } else if (status === 'ACTIVE') {
        statusColor = this.palette.emberCore;
      }

      ctx.font = `600 10px ${this.fonts.UI}`;
      ctx.textBaseline = 'middle';
      ctx.textAlign = 'left';
      ctx.fillStyle = statusColor;
      ctx.fillText(`SPOOL · ${status}`, x, labelY);

      ctx.textAlign = 'right';
      ctx.fillStyle = spool.isEmpty() ? '#ff7256' : this.palette.ivoryText;
      ctx.fillText(`${remDisplay}/${maxDisplay}`, x + w, labelY);

      // Track background
      ctx.fillStyle = '#120b09';
      ctx.fillRect(x, barY, w, h);

      // Depleting spool fill bar
      const fillW = Math.max(0, Math.min(w, w * visualRatio));
      if (fillW > 2) {
        const spoolGrad = ctx.createLinearGradient(x, barY, x + w, barY);
        if (spool.isLow()) {
          spoolGrad.addColorStop(0, '#8e1c0a');
          spoolGrad.addColorStop(1, '#ff6e24');
        } else {
          spoolGrad.addColorStop(0, '#b54c12');
          spoolGrad.addColorStop(0.6, '#ff9c2a');
          spoolGrad.addColorStop(1, '#ffe699');
        }
        ctx.fillStyle = spoolGrad;
        ctx.fillRect(x + 1, barY + 1, fillW - 2, h - 2);
      }

      // Active depletion shimmer on live fill edge
      if (spool.isDepleting && fillW > 4) {
        const pulse = 0.6 + 0.4 * Math.sin(elapsed * 14);
        ctx.fillStyle = `rgba(255, 248, 212, ${pulse.toFixed(2)})`;
        ctx.fillRect(x + fillW - 2.5, barY, 2.5, h);
      }

      ctx.strokeStyle =
        spool.emptyAlertTimer > 0
          ? 'rgba(255, 92, 62, 0.85)'
          : 'rgba(185, 174, 164, 0.32)';
      ctx.lineWidth = 1;
      ctx.strokeRect(x, barY, w, h);
    }

    /**
     * Draws the Winding Progress bar and valid wrap counter.
     * @param {CanvasRenderingContext2D} ctx
     * @param {number} x
     * @param {number} labelY
     * @param {number} barY
     * @param {number} w
     * @param {number} h
     */
    _drawProgressMeter(ctx, x, labelY, barY, w, h) {
      const pct = Math.round(this.windingProgress * 100);
      const completed = this.seamPattern.getCompletedCount();
      const total = this.seamPattern.sections.length || 1;

      ctx.font = `600 10px ${this.fonts.UI}`;
      ctx.textBaseline = 'middle';
      ctx.textAlign = 'left';
      ctx.fillStyle = this.palette.ashText;
      ctx.fillText('SEAM PROGRESS', x, labelY);

      ctx.textAlign = 'right';
      ctx.fillStyle = this.seamPattern.isComplete() ? this.palette.emberCore : this.palette.goldTrim;
      ctx.fillText(`${completed}/${total} · ${pct}%`, x + w, labelY);

      // Track background
      ctx.fillStyle = '#120b09';
      ctx.fillRect(x, barY, w, h);

      // Fill bar
      const fillW = Math.max(0, Math.min(w, w * this.windingProgress));
      const progGrad = ctx.createLinearGradient(x, barY, x + w, barY);
      progGrad.addColorStop(0, '#c75414');
      progGrad.addColorStop(0.7, '#ff9c2a');
      progGrad.addColorStop(1, '#ffe89c');
      ctx.fillStyle = progGrad;
      ctx.fillRect(x + 1, barY + 1, Math.max(0, fillW - 2), h - 2);

      // Segment ticks per seam pattern section
      ctx.strokeStyle = 'rgba(15, 9, 8, 0.75)';
      ctx.lineWidth = 1.5;
      for (let i = 1; i < total; i++) {
        const tx = x + (w * i) / total;
        ctx.beginPath();
        ctx.moveTo(tx, barY);
        ctx.lineTo(tx, barY + h);
        ctx.stroke();
      }

      ctx.strokeStyle = 'rgba(185, 174, 164, 0.32)';
      ctx.lineWidth = 1;
      ctx.strokeRect(x, barY, w, h);
    }

    /**
     * Renders the target seam pattern sequence strip showing completed, current,
     * and remaining sections along with sequence feedback.
     * @param {CanvasRenderingContext2D} ctx
     * @param {number} elapsed
     */
    _drawSeamPatternStrip(ctx, elapsed) {
      const { x, y, width } = this.playableArea;
      const cx = x + width * 0.5;
      const panelW = 548;
      const panelH = 66;
      const panelX = cx - panelW * 0.5;
      const panelY = y + 70;

      const patternState = this.seamPattern;
      const sections = patternState.sections;
      const feedback = patternState.feedback;
      const isIncorrect = feedback.status === 'incorrect' && feedback.timer > 0;
      const isComplete = patternState.isComplete();

      ctx.save();

      EmberBobbin.ForgePrimitives.traceChamferedRect(ctx, panelX, panelY, panelW, panelH, 7);
      ctx.fillStyle = 'rgba(15, 9, 8, 0.88)';
      ctx.fill();

      let borderColor = 'rgba(216, 155, 75, 0.24)';
      if (isIncorrect) {
        borderColor = 'rgba(255, 86, 58, 0.82)';
      } else if (isComplete) {
        borderColor = 'rgba(255, 212, 112, 0.72)';
      } else if (feedback.status === 'correct' && feedback.timer > 0) {
        borderColor = 'rgba(255, 178, 72, 0.65)';
      }
      ctx.strokeStyle = borderColor;
      ctx.lineWidth = isIncorrect || isComplete ? 1.8 : 1.2;
      ctx.stroke();

      // Header row: pattern name (left) & remaining/feedback badge (right)
      const headerY = panelY + 15;
      ctx.font = `600 10px ${this.fonts.UI}`;
      ctx.textBaseline = 'middle';
      ctx.textAlign = 'left';
      ctx.fillStyle = this.palette.ashText;
      ctx.fillText(`SEAM PATTERN · ${patternState.patternName}`, panelX + 18, headerY);

      let statusText = `${patternState.getRemainingCount()} REMAINING`;
      let statusColor = 'rgba(196, 180, 165, 0.78)';
      if (isIncorrect && feedback.message) {
        statusText = feedback.message;
        statusColor = '#ff7256';
      } else if (isComplete) {
        statusText = 'SEAM PATTERN COMPLETE';
        statusColor = this.palette.emberCore;
      } else if (feedback.status === 'correct' && feedback.timer > 0) {
        statusText = feedback.message;
        statusColor = this.palette.emberHot;
      }

      ctx.textAlign = 'right';
      ctx.fillStyle = statusColor;
      ctx.fillText(statusText, panelX + panelW - 18, headerY);

      // Sequence tiles row
      const count = sections.length;
      const tileW = Math.min(34, Math.floor((panelW - 80) / Math.max(1, count) - 10));
      const tileH = 26;
      const gap = count > 8 ? 10 : 14;
      const totalRowW = count * tileW + Math.max(0, count - 1) * gap;
      const startX = cx - totalRowW * 0.5;
      const tileY = panelY + 31;
      const centerRowY = tileY + tileH * 0.5;

      // Connecting stitch lines between pattern section tiles
      for (let i = 0; i < count - 1; i++) {
        const leftEdge = startX + i * (tileW + gap) + tileW;
        const rightEdge = leftEdge + gap;
        const completed = sections[i].status === 'completed';

        ctx.save();
        if (completed) {
          ctx.strokeStyle = this.palette.emberHot;
          ctx.lineWidth = 2.2;
        } else {
          ctx.strokeStyle = 'rgba(185, 174, 164, 0.25)';
          ctx.lineWidth = 1.4;
          ctx.setLineDash([3, 3]);
        }
        ctx.beginPath();
        ctx.moveTo(leftEdge, centerRowY);
        ctx.lineTo(rightEdge, centerRowY);
        ctx.stroke();
        ctx.restore();
      }

      // Render each section tile
      for (let i = 0; i < count; i++) {
        const sec = sections[i];
        const tx = startX + i * (tileW + gap);
        const isCurrent = sec.status === 'current';
        const isDone = sec.status === 'completed';
        const isCinder = sec.nodeId === 'cinder';

        ctx.save();
        EmberBobbin.ForgePrimitives.traceChamferedRect(ctx, tx, tileY, tileW, tileH, 4);

        if (isDone) {
          const doneGrad = ctx.createLinearGradient(tx, tileY, tx, tileY + tileH);
          doneGrad.addColorStop(0, '#a8531b');
          doneGrad.addColorStop(1, '#5e280c');
          ctx.fillStyle = doneGrad;
          ctx.fill();
          ctx.strokeStyle = sec.flash > 0 ? this.palette.emberCore : this.palette.goldTrim;
          ctx.lineWidth = 1.5 + sec.flash;
          ctx.stroke();
        } else if (isCurrent) {
          const pulse = 0.78 + 0.22 * Math.sin(elapsed * 5.2);
          ctx.fillStyle = isIncorrect ? 'rgba(92, 24, 18, 0.95)' : 'rgba(56, 30, 16, 0.95)';
          ctx.fill();
          ctx.strokeStyle = isIncorrect
            ? '#ff6145'
            : `rgba(255, 198, 92, ${pulse.toFixed(3)})`;
          ctx.lineWidth = 2;
          ctx.stroke();

          // Small target caret above current required step
          ctx.fillStyle = isIncorrect ? '#ff7256' : this.palette.emberCore;
          ctx.beginPath();
          ctx.moveTo(tx + tileW * 0.5, tileY - 2);
          ctx.lineTo(tx + tileW * 0.5 - 4, tileY - 7);
          ctx.lineTo(tx + tileW * 0.5 + 4, tileY - 7);
          ctx.closePath();
          ctx.fill();
        } else {
          ctx.fillStyle = 'rgba(26, 20, 18, 0.9)';
          ctx.fill();
          ctx.strokeStyle = 'rgba(130, 118, 110, 0.35)';
          ctx.lineWidth = 1;
          ctx.stroke();
        }

        // Tile label: 1·C / 2·H / 3·B / 4·A
        const codeLabel =
          sec.tileLabel ||
          (sec.nodeId === 'cinder'
            ? '1·C'
            : sec.nodeId === 'bellows'
              ? '3·B'
              : sec.nodeId === 'anvil'
                ? '4·A'
                : '2·H');
        ctx.font = `${isCurrent || isDone ? '700' : '600'} 10px ${this.fonts.UI}`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillStyle = isDone
          ? this.palette.emberCore
          : isCurrent
            ? this.palette.ivoryText
            : 'rgba(220, 206, 192, 0.78)';
        ctx.fillText(codeLabel, tx + tileW * 0.5, centerRowY + 0.5);

        ctx.restore();
      }

      ctx.restore();
    }

    /**
     * Draws forged iron support rails & mounting bosses anchoring all bobbin nodes.
     * @param {CanvasRenderingContext2D} ctx
     */
    _drawSupportBridge(ctx) {
      const nodes = this.nodes;
      ctx.save();

      if (nodes.length === 2) {
        const [nodeA, nodeB] = nodes;
        const barGrad = ctx.createLinearGradient(0, nodeA.y - 11, 0, nodeA.y + 11);
        barGrad.addColorStop(0, '#3e3531');
        barGrad.addColorStop(0.5, '#251e1c');
        barGrad.addColorStop(1, '#140f0e');

        ctx.fillStyle = barGrad;
        ctx.fillRect(nodeA.x, nodeA.y - 9, nodeB.x - nodeA.x, 18);
        ctx.strokeStyle = 'rgba(216, 155, 75, 0.16)';
        ctx.lineWidth = 1;
        ctx.strokeRect(nodeA.x, nodeA.y - 9, nodeB.x - nodeA.x, 18);

        const midX = (nodeA.x + nodeB.x) * 0.5;
        const midY = (nodeA.y + nodeB.y) * 0.5;
        EmberBobbin.ForgePrimitives.traceChamferedRect(ctx, midX - 18, midY - 14, 36, 28, 4);
        ctx.fillStyle = '#2b2320';
        ctx.fill();
        ctx.strokeStyle = 'rgba(216, 155, 75, 0.28)';
        ctx.stroke();
      } else {
        // Multi-node forged iron frame connecting each adjacent node pair
        ctx.strokeStyle = '#2a221f';
        ctx.lineWidth = 14;
        ctx.lineJoin = 'round';
        ctx.beginPath();
        for (let i = 0; i < nodes.length; i++) {
          const n = nodes[i];
          if (i === 0) ctx.moveTo(n.x, n.y);
          else ctx.lineTo(n.x, n.y);
        }
        ctx.closePath();
        ctx.stroke();

        ctx.strokeStyle = 'rgba(216, 155, 75, 0.18)';
        ctx.lineWidth = 1.2;
        ctx.stroke();
      }

      for (const node of nodes) {
        ctx.beginPath();
        ctx.arc(node.x, node.y, node.outerRadius + 9, 0, Math.PI * 2);
        ctx.fillStyle = '#1b1412';
        ctx.fill();
        ctx.strokeStyle = 'rgba(185, 174, 164, 0.16)';
        ctx.lineWidth = 1.5;
        ctx.stroke();
      }

      ctx.restore();
    }

    /**
     * Draws glowing ember thread paths connecting all bobbin nodes in the active layout,
     * visually responding to threadTension, strain, snapping, and winding flow.
     * @param {CanvasRenderingContext2D} ctx
     * @param {number} elapsed
     */
    _drawThreadPaths(ctx, elapsed) {
      const nodes = this.nodes;
      const isSpoolEmpty = this.threadSpool.isEmpty();
      const isSnapped = this.tensionSystem.isSnapped;
      const isExcessive = this.tensionSystem.isExcessive();

      const slack = Math.max(0, 1 - this.threadTension);
      const vibration =
        !isSpoolEmpty && !isSnapped && isExcessive
          ? Math.sin(elapsed * 58) * 3.6
          : !isSpoolEmpty && !isSnapped && this.threadTension > 0.55
            ? Math.sin(elapsed * 40) * (this.threadTension - 0.55) * 1.8
            : 0;

      const paths = [];
      if (nodes.length === 2) {
        const [nodeA, nodeB] = nodes;
        const dx = nodeB.x - nodeA.x;
        const dy = nodeB.y - nodeA.y;
        const dist = Math.hypot(dx, dy) || 1;
        const nx = -dy / dist;
        const ny = dx / dist;
        const rA = this._getEffectiveWindingRadius(nodeA);
        const rB = this._getEffectiveWindingRadius(nodeB);

        paths.push(
          {
            ax: nodeA.x - nx * rA,
            ay: nodeA.y - ny * rA,
            bx: nodeB.x - nx * rB,
            by: nodeB.y - ny * rB,
            sag: slack * 16 + vibration,
            flowDir: 1,
          },
          {
            ax: nodeA.x + nx * rA,
            ay: nodeA.y + ny * rA,
            bx: nodeB.x + nx * rB,
            by: nodeB.y + ny * rB,
            sag: slack * 24 - vibration * 0.7,
            flowDir: -1,
          }
        );
      } else {
        // Multi-node closed filament loop connecting every adjacent pair
        const cx = nodes.reduce((s, n) => s + n.x, 0) / nodes.length;
        const cy = nodes.reduce((s, n) => s + n.y, 0) / nodes.length;

        for (let i = 0; i < nodes.length; i++) {
          const nA = nodes[i];
          const nB = nodes[(i + 1) % nodes.length];
          const dx = nB.x - nA.x;
          const dy = nB.y - nA.y;
          const dist = Math.hypot(dx, dy) || 1;
          let nx = -dy / dist;
          let ny = dx / dist;

          // Push tangent normal outward from polygon centroid
          const midX = (nA.x + nB.x) * 0.5;
          const midY = (nA.y + nB.y) * 0.5;
          if (nx * (midX - cx) + ny * (midY - cy) < 0) {
            nx = -nx;
            ny = -ny;
          }

          const rA = this._getEffectiveWindingRadius(nA);
          const rB = this._getEffectiveWindingRadius(nB);

          paths.push({
            ax: nA.x + nx * rA,
            ay: nA.y + ny * rA,
            bx: nB.x + nx * rB,
            by: nB.y + ny * rB,
            sag: slack * 14 + (i % 2 === 0 ? vibration : -vibration * 0.8),
            flowDir: 1,
          });
        }
      }

      ctx.save();

      for (const path of paths) {
        const ctrlX = (path.ax + path.bx) * 0.5;
        const ctrlY = (path.ay + path.by) * 0.5 + path.sag;

        if (isSnapped) {
          // Severed recoiling filament stubs during snap recovery
          const recProgress = this.tensionSystem.getRecoveryProgress();
          const recoilLen = 0.22 + recProgress * 0.16;
          const whip = Math.sin(elapsed * 22) * (1 - recProgress) * 10;

          ctx.strokeStyle = 'rgba(255, 118, 56, 0.72)';
          ctx.lineWidth = 2;
          ctx.lineCap = 'round';
          ctx.beginPath();
          ctx.moveTo(path.ax, path.ay);
          ctx.quadraticCurveTo(
            path.ax + (path.bx - path.ax) * (recoilLen * 0.5),
            path.ay + 12 + whip,
            path.ax + (path.bx - path.ax) * recoilLen,
            path.ay + 18 - whip
          );
          ctx.stroke();

          ctx.beginPath();
          ctx.moveTo(path.bx, path.by);
          ctx.quadraticCurveTo(
            path.bx - (path.bx - path.ax) * (recoilLen * 0.5),
            path.by + 12 - whip,
            path.bx - (path.bx - path.ax) * recoilLen,
            path.by + 18 + whip
          );
          ctx.stroke();
          continue;
        }

        if (isSpoolEmpty) {
          // Cooled ash-gray slack filament when spool supply is exhausted
          ctx.strokeStyle = 'rgba(110, 82, 74, 0.45)';
          ctx.lineWidth = 2;
          ctx.setLineDash([5, 5]);
          ctx.beginPath();
          ctx.moveTo(path.ax, path.ay);
          ctx.quadraticCurveTo(ctrlX, ctrlY, path.bx, path.by);
          ctx.stroke();
          ctx.setLineDash([]);
          continue;
        }

        // Outer ember glow halo scaled by tension (shifts hot crimson-orange under excess tension)
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        ctx.strokeStyle = isExcessive
          ? `rgba(255, 68, 32, ${(0.48 + 0.22 * Math.sin(elapsed * 20)).toFixed(3)})`
          : `rgba(255, 112, 24, ${(0.24 + this.threadTension * 0.42).toFixed(3)})`;
        ctx.lineWidth = (isExcessive ? 10 : 7) + this.threadTension * 5;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(path.ax, path.ay);
        ctx.quadraticCurveTo(ctrlX, ctrlY, path.bx, path.by);
        ctx.stroke();
        ctx.restore();

        // Main hot filament strand
        const strandGrad = ctx.createLinearGradient(path.ax, path.ay, path.bx, path.by);
        strandGrad.addColorStop(0, '#ff771c');
        strandGrad.addColorStop(0.5, this.threadTension > 0.55 ? '#fff2be' : '#ffba52');
        strandGrad.addColorStop(1, '#ff6818');

        ctx.strokeStyle = strandGrad;
        ctx.lineWidth = 2.4 + this.threadTension * 1.1;
        ctx.beginPath();
        ctx.moveTo(path.ax, path.ay);
        ctx.quadraticCurveTo(ctrlX, ctrlY, path.bx, path.by);
        ctx.stroke();

        // White-hot inner core line
        ctx.strokeStyle = `rgba(255, 246, 206, ${(0.38 + this.threadTension * 0.55).toFixed(3)})`;
        ctx.lineWidth = 1.1;
        ctx.beginPath();
        ctx.moveTo(path.ax, path.ay);
        ctx.quadraticCurveTo(ctrlX, ctrlY, path.bx, path.by);
        ctx.stroke();

        // Traveling ember beads showing active winding flow between nodes
        const beadCount = 3;
        for (let i = 0; i < beadCount; i++) {
          const baseT = (this._threadFlowPhase + i / beadCount) % 1;
          const t = path.flowDir > 0 ? baseT : 1 - baseT;
          const invT = 1 - t;
          const px = invT * invT * path.ax + 2 * invT * t * ctrlX + t * t * path.bx;
          const py = invT * invT * path.ay + 2 * invT * t * ctrlY + t * t * path.by;

          ctx.fillStyle = this.palette.emberCore;
          ctx.beginPath();
          ctx.arc(px, py, this.isValidWinding ? 2.6 : 1.9, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      ctx.restore();
    }

    /**
     * Draws an individual forged-iron & ember-wound bobbin node with animated
     * thread wrapping, visible rotation, sequence indicator, and invalid feedback.
     * @param {CanvasRenderingContext2D} ctx
     * @param {object} node
     * @param {number} elapsed
     */
    _drawBobbinNode(ctx, node, elapsed, nodeIndex = 0) {
      const {
        x,
        y,
        outerRadius,
        windingRadius,
        coreRadius,
        rotation,
        wrapProgress,
        wrapFlash,
        hoverAmount,
        selectedAmount,
        activeAmount,
      } = node;
      const isExpected = this.expectedNodeId === node.id;
      const isInvalid = this.invalidNodeId === node.id && this.invalidTimer > 0;
      const pulse = 0.86 + 0.14 * Math.sin(elapsed * 2.8 + (node.id === 'hearth' ? 1.2 : 0));

      ctx.save();
      ctx.translate(x, y);

      // Additive ember surge aura when actively winding this node or on wrap completion
      if (activeAmount > 0.02 || wrapFlash > 0.02) {
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        const activePulse = 0.88 + 0.12 * Math.sin(elapsed * 12);
        const surgeAlpha = Math.max(activeAmount * 0.28, wrapFlash * 0.36);
        const surge = ctx.createRadialGradient(0, 0, coreRadius, 0, 0, (outerRadius + 30) * activePulse);
        surge.addColorStop(0, `rgba(255, 195, 82, ${surgeAlpha.toFixed(3)})`);
        surge.addColorStop(0.65, `rgba(255, 96, 22, ${(surgeAlpha * 0.85).toFixed(3)})`);
        surge.addColorStop(1, 'rgba(255, 60, 10, 0)');
        ctx.fillStyle = surge;
        ctx.beginPath();
        ctx.arc(0, 0, outerRadius + 30, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }

      // Invalid sequence warning flash ring
      if (isInvalid) {
        const warnAlpha = Math.min(1, this.invalidTimer * 2) * (0.65 + 0.35 * Math.sin(elapsed * 32));
        ctx.strokeStyle = `rgba(255, 72, 48, ${warnAlpha.toFixed(3)})`;
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(0, 0, outerRadius + 13, 0, Math.PI * 2);
        ctx.stroke();
      } else if (isExpected) {
        // Subtle pulsing beckon ring indicating the next expected node in the sequence
        const beckonAlpha = 0.25 + 0.18 * Math.sin(elapsed * 4.5);
        ctx.strokeStyle = `rgba(255, 174, 68, ${beckonAlpha.toFixed(3)})`;
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.arc(0, 0, outerRadius + 14, 0, Math.PI * 2);
        ctx.stroke();
      }

      // Selection ring & corner reticle ticks for the currently selected node
      if (selectedAmount > 0.02) {
        const selRingAlpha = (0.38 + 0.28 * activeAmount) * selectedAmount;
        ctx.strokeStyle = `rgba(255, 196, 94, ${selRingAlpha.toFixed(3)})`;
        ctx.lineWidth = 1.8 + activeAmount * 1.2;
        ctx.setLineDash([8, 6]);
        ctx.beginPath();
        ctx.arc(0, 0, outerRadius + 10, 0, Math.PI * 2);
        ctx.stroke();
        ctx.setLineDash([]);

        const tickDist = outerRadius + 16;
        ctx.strokeStyle = `rgba(255, 222, 148, ${(0.65 * selectedAmount).toFixed(3)})`;
        ctx.lineWidth = 2;
        for (let t = 0; t < 4; t++) {
          const a = t * (Math.PI * 0.5) + Math.PI * 0.25;
          ctx.beginPath();
          ctx.moveTo(Math.cos(a) * (tickDist - 4), Math.sin(a) * (tickDist - 4));
          ctx.lineTo(Math.cos(a) * (tickDist + 4), Math.sin(a) * (tickDist + 4));
          ctx.stroke();
        }
      }

      // Subtle hover halo when pointer hovers over a node
      if (hoverAmount > 0.02 && activeAmount <= 0.5) {
        ctx.strokeStyle = `rgba(255, 178, 72, ${(0.25 * hoverAmount).toFixed(3)})`;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(0, 0, outerRadius + 6, 0, Math.PI * 2);
        ctx.stroke();
      }

      // Wound ember coil shrinking smoothly with remaining spool supply
      const spoolRatio = this.threadSpool.getVisualRatio();
      const effectiveRadius = this._getEffectiveWindingRadius(node);

      if (spoolRatio > 0.01) {
        ctx.save();
        const coilGrad = ctx.createRadialGradient(0, 0, coreRadius, 0, 0, effectiveRadius + 4);
        coilGrad.addColorStop(0, '#9e2608');
        coilGrad.addColorStop(0.55, activeAmount > 0.3 ? '#ff9836' : '#ff7d20');
        coilGrad.addColorStop(0.85, activeAmount > 0.3 ? '#ffe89e' : '#ffcf6e');
        coilGrad.addColorStop(1, '#d8450c');
        ctx.fillStyle = coilGrad;
        ctx.beginPath();
        ctx.arc(0, 0, effectiveRadius, 0, Math.PI * 2);
        ctx.fill();

        // Concentric glowing filament wrap lines scaling with remaining supply
        ctx.strokeStyle = `rgba(255, 240, 190, ${((0.55 + activeAmount * 0.35) * pulse).toFixed(3)})`;
        ctx.lineWidth = 1.2;
        for (let wr = coreRadius + 3; wr < effectiveRadius - 0.5; wr += 4) {
          ctx.beginPath();
          ctx.arc(0, 0, wr, 0, Math.PI * 2);
          ctx.stroke();
        }

        // Subtle animated drain shimmer ring around coil perimeter during depletion
        if (this.threadSpool.isDepleting) {
          const drainAlpha = 0.35 + 0.3 * Math.sin(elapsed * 16);
          ctx.strokeStyle = `rgba(255, 232, 165, ${drainAlpha.toFixed(3)})`;
          ctx.lineWidth = 1.8;
          ctx.beginPath();
          ctx.arc(0, 0, effectiveRadius + 0.5, 0, Math.PI * 2);
          ctx.stroke();
        }
        ctx.restore();
      } else {
        // Bare dark iron core rim when spool is empty
        ctx.strokeStyle = 'rgba(130, 72, 58, 0.45)';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.arc(0, 0, coreRadius + 1.5, 0, Math.PI * 2);
        ctx.stroke();
      }

      // Animated live thread wrap sweeping around the node during a valid wrap pass
      if (wrapProgress > 0.01 && spoolRatio > 0.01) {
        this._drawWrapAnimation(ctx, node, effectiveRadius);
      }

      // Rotating forged-iron bobbin wheel (outer flange, spokes, notches)
      ctx.save();
      ctx.rotate(rotation);

      ctx.strokeStyle = '#362e2b';
      ctx.lineWidth = 9;
      ctx.beginPath();
      ctx.arc(0, 0, outerRadius - 4.5, 0, Math.PI * 2);
      ctx.stroke();

      ctx.strokeStyle =
        isInvalid
          ? '#ff5f42'
          : activeAmount > 0.25 || hoverAmount > 0.2 || selectedAmount > 0.5
            ? '#ffbe6b'
            : this.palette.bronzeRim;
      ctx.lineWidth = 1.8 + activeAmount * 0.7;
      ctx.beginPath();
      ctx.arc(0, 0, outerRadius, 0, Math.PI * 2);
      ctx.stroke();

      ctx.strokeStyle = 'rgba(255, 200, 130, 0.32)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.arc(0, 0, outerRadius - 9, 0, Math.PI * 2);
      ctx.stroke();

      const spokeCount = 6;
      for (let i = 0; i < spokeCount; i++) {
        const angle = (i / spokeCount) * Math.PI * 2;
        ctx.save();
        ctx.rotate(angle);

        ctx.fillStyle = '#473d39';
        ctx.fillRect(coreRadius - 2, -3.5, outerRadius - coreRadius - 4, 7);
        ctx.strokeStyle = 'rgba(255, 210, 160, 0.22)';
        ctx.lineWidth = 0.8;
        ctx.strokeRect(coreRadius - 2, -3.5, outerRadius - coreRadius - 4, 7);

        ctx.fillStyle = i === 0 ? this.palette.emberCore : this.palette.goldTrim;
        ctx.beginPath();
        ctx.arc(outerRadius - 4.5, 0, i === 0 ? 3.2 : 2.3, 0, Math.PI * 2);
        ctx.fill();

        ctx.restore();
      }

      const hubGrad = ctx.createRadialGradient(-4, -4, 2, 0, 0, coreRadius);
      hubGrad.addColorStop(0, '#8d7f76');
      hubGrad.addColorStop(0.65, '#3b322e');
      hubGrad.addColorStop(1, '#1c1614');
      ctx.fillStyle = hubGrad;
      ctx.beginPath();
      ctx.arc(0, 0, coreRadius, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = activeAmount > 0.25 ? this.palette.emberCore : this.palette.goldTrim;
      ctx.lineWidth = 1.6;
      ctx.stroke();

      ctx.beginPath();
      for (let s = 0; s < 6; s++) {
        const a = (s / 6) * Math.PI * 2;
        const px = Math.cos(a) * 7.5;
        const py = Math.sin(a) * 7.5;
        if (s === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
      ctx.fillStyle = '#181210';
      ctx.fill();
      ctx.strokeStyle = 'rgba(255, 198, 120, 0.55)';
      ctx.lineWidth = 1;
      ctx.stroke();

      ctx.restore();

      // Subtle node nameplate & sequence / warning status badge beneath spool
      const keyTag = `[${nodeIndex + 1}]`;
      const nameOffsetY = outerRadius <= 40 ? outerRadius + 18 : outerRadius + 26;
      const badgeOffsetY = outerRadius <= 40 ? outerRadius + 30 : outerRadius + 40;
      ctx.font = `600 10px ${this.fonts.UI}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle =
        activeAmount > 0.2 || selectedAmount > 0.5 || hoverAmount > 0.2
          ? this.palette.emberCore
          : 'rgba(196, 180, 165, 0.62)';
      ctx.fillText(`${keyTag} ${node.label}`, 0, nameOffsetY);

      let badgeText = '';
      let badgeColor = 'rgba(216, 155, 75, 0.85)';
      if (isInvalid) {
        badgeText = this.lastInvalidReason || 'INVALID SEQUENCE';
        badgeColor = '#ff7256';
      } else if (activeAmount > 0.25) {
        badgeText = `WINDING ${Math.round(wrapProgress * 100)}%`;
        badgeColor = this.palette.emberHot;
      } else if (isExpected) {
        badgeText = selectedAmount > 0.45 ? 'READY TO WIND' : 'NEXT NODE';
        badgeColor = this.palette.emberCore;
      } else if (selectedAmount > 0.45) {
        badgeText = 'SELECTED';
      }

      if (badgeText) {
        ctx.font = `600 9px ${this.fonts.UI}`;
        ctx.fillStyle = badgeColor;
        ctx.fillText(badgeText, 0, badgeOffsetY);
      }

      ctx.restore();
    }

    /**
     * Draws the animated glowing thread wrap arc sweeping around a node as it winds.
     * @param {CanvasRenderingContext2D} ctx
     * @param {object} node
     * @param {number} [coilRadius]
     */
    _drawWrapAnimation(ctx, node, coilRadius = node.windingRadius) {
      const startAngle = -Math.PI * 0.5;
      const endAngle = startAngle + node.wrapProgress * Math.PI * 2;
      const wrapRadius = coilRadius + 3.5;

      ctx.save();
      ctx.globalCompositeOperation = 'lighter';

      // Glowing outer wrap arc
      ctx.strokeStyle = 'rgba(255, 148, 38, 0.65)';
      ctx.lineWidth = 6.5;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.arc(0, 0, wrapRadius, startAngle, endAngle, false);
      ctx.stroke();

      // White-hot filament core
      ctx.strokeStyle = 'rgba(255, 245, 200, 0.95)';
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.arc(0, 0, wrapRadius, startAngle, endAngle, false);
      ctx.stroke();

      // Bright leading wrap tip orbiting the spool
      const tipX = Math.cos(endAngle) * wrapRadius;
      const tipY = Math.sin(endAngle) * wrapRadius;
      const tipGlow = ctx.createRadialGradient(tipX, tipY, 0, tipX, tipY, 9);
      tipGlow.addColorStop(0, 'rgba(255, 252, 224, 1)');
      tipGlow.addColorStop(0.5, 'rgba(255, 148, 42, 0.8)');
      tipGlow.addColorStop(1, 'rgba(255, 70, 12, 0)');
      ctx.fillStyle = tipGlow;
      ctx.beginPath();
      ctx.arc(tipX, tipY, 9, 0, Math.PI * 2);
      ctx.fill();

      ctx.restore();
    }

    /**
     * Draws an unobtrusive control legend along the lower rim of the Forge Workbay.
     * @param {CanvasRenderingContext2D} ctx
     */
    _drawControlHint(ctx) {
      const { x, y, width, height } = this.playableArea;
      const keyRange = `1-${this.nodes.length}`;
      ctx.save();
      ctx.font = `500 11px ${this.fonts.UI}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = 'rgba(196, 180, 165, 0.56)';
      ctx.fillText(
        `FOLLOW SEAM PATTERN (CLICK / ${keyRange} / A-D / TAB)   ·   HOLD SPACE / W OR DRAG CLOCKWISE TO WIND`,
        x + width * 0.5,
        y + height - 20
      );
      ctx.restore();
    }
  }

  EmberBobbin.CinderHearthBobbin = CinderHearthBobbin;
})(window);
