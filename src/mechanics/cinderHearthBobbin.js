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
   * Tracks bobbin rotation, thread tension, and winding progress while exposing
   * clean pointer-interaction hooks without spool depletion or level logic.
   */
  class CinderHearthBobbin {
    /**
     * @param {object} config
     */
    constructor(config) {
      this.config = config;
      this.palette = config.PALETTE;
      this.fonts = config.FONTS;
      this.playableArea = config.PLAYABLE_AREA;
      this.bobbinCfg = config.BOBBIN;

      const cx = this.playableArea.x + this.playableArea.width * 0.5;
      const cy = this.playableArea.y + this.playableArea.height * 0.5 + this.bobbinCfg.NODE_OFFSET_Y;

      this.nodes = [
        this._createNode('cinder', 'CINDER NODE', cx + this.bobbinCfg.NODE_A_OFFSET_X, cy, 0),
        this._createNode('hearth', 'HEARTH NODE', cx + this.bobbinCfg.NODE_B_OFFSET_X, cy, Math.PI / 6),
      ];

      // Core mechanism state variables (ready for future gameplay systems)
      this.threadTension = this.bobbinCfg.BASE_TENSION;
      this.targetTension = this.bobbinCfg.BASE_TENSION;
      this.windingProgress = 0;
      this.totalRevolutions = 0;

      // Player selection & winding control state
      this.hoveredNodeId = null;
      this.selectedNodeId = this.nodes[0].id;
      this.activeNodeId = null;
      this.isInteracting = false;
      this.isMouseWinding = false;
      this.isKeyboardWinding = false;
      this._heldWindKeys = new Set();
      this._lastDragAngle = null;
      this._dragAngularDelta = 0;
    }

    /**
     * Creates a bobbin node state object.
     * @param {string} id
     * @param {string} label
     * @param {number} x
     * @param {number} y
     * @param {number} initialRotation
     * @returns {object}
     */
    _createNode(id, label, x, y, initialRotation) {
      return {
        id,
        label,
        x,
        y,
        outerRadius: this.bobbinCfg.OUTER_RADIUS,
        windingRadius: this.bobbinCfg.WINDING_RADIUS,
        coreRadius: this.bobbinCfg.CORE_RADIUS,
        hitRadius: this.bobbinCfg.HIT_RADIUS,
        rotation: initialRotation,
        angularVelocity: this.bobbinCfg.BASE_ANGULAR_VELOCITY,
        hoverAmount: 0,
        selectedAmount: id === 'cinder' ? 1 : 0,
        activeAmount: 0,
      };
    }

    /**
     * Resets mechanism state and transient interaction flags.
     */
    reset() {
      this.threadTension = this.bobbinCfg.BASE_TENSION;
      this.targetTension = this.bobbinCfg.BASE_TENSION;
      this.windingProgress = 0;
      this.totalRevolutions = 0;

      this.nodes[0].rotation = 0;
      this.nodes[1].rotation = Math.PI / 6;
      this.selectedNodeId = this.nodes[0].id;

      for (const node of this.nodes) {
        node.angularVelocity = this.bobbinCfg.BASE_ANGULAR_VELOCITY;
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
      this.isMouseWinding = false;
      this.isKeyboardWinding = false;
      this._heldWindKeys.clear();
      this._lastDragAngle = null;
      this._dragAngularDelta = 0;
      this.targetTension = this.bobbinCfg.BASE_TENSION;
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

      this.selectedNodeId = targetNode.id;
      if (this.isKeyboardWinding && !this.isMouseWinding) {
        this.activeNodeId = targetNode.id;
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
        if (key === '1' || code === 'Digit1' || code === 'ArrowLeft' || key === 'ArrowLeft' || code === 'KeyA' || key === 'a' || key === 'A') {
          if (typeof event.preventDefault === 'function') event.preventDefault();
          this.selectNodeByIndex(0);
          return true;
        }
        if (key === '2' || code === 'Digit2' || code === 'ArrowRight' || key === 'ArrowRight' || code === 'KeyD' || key === 'd' || key === 'D') {
          if (typeof event.preventDefault === 'function') event.preventDefault();
          this.selectNodeByIndex(1);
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
        this._heldWindKeys.add(windKey);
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
      this._syncInteractionState();
      return true;
    }

    /**
     * Reconciles mouse and keyboard winding states into unified interaction flags.
     */
    _syncInteractionState() {
      this.isKeyboardWinding = this._heldWindKeys.size > 0 && Boolean(this._getNodeById(this.selectedNodeId));
      this.isInteracting = this.isMouseWinding || this.isKeyboardWinding;

      if (this.isMouseWinding && this.activeNodeId) {
        this.targetTension = this.bobbinCfg.INTERACT_TENSION;
      } else if (this.isKeyboardWinding && this.selectedNodeId) {
        this.activeNodeId = this.selectedNodeId;
        this.targetTension = this.bobbinCfg.INTERACT_TENSION;
      } else {
        this.activeNodeId = null;
        this.targetTension = this.bobbinCfg.BASE_TENSION;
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
     * Updates hover/drag tracking for mouse node selection and rotary winding.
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
            this._dragAngularDelta += delta;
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
     * Selects a valid bobbin node and begins mouse winding/grabbing.
     * Ignores clicks outside valid node bounds.
     * @param {number} x
     * @param {number} y
     * @returns {boolean} True if a valid node was selected and grabbed.
     */
    onPointerDown(x, y) {
      const hit = this.hitTestNode(x, y);
      if (!hit) return false;

      this.hoveredNodeId = hit.id;
      this.selectedNodeId = hit.id;
      this.activeNodeId = hit.id;
      this.isMouseWinding = true;
      this._lastDragAngle = Math.atan2(y - hit.y, x - hit.x);
      this._dragAngularDelta = 0;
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
      this._syncInteractionState();

      const hit = this.hitTestNode(x, y);
      this.hoveredNodeId = hit ? hit.id : null;
      return true;
    }

    /**
     * Sets target thread tension in [0, 1] for external systems.
     * @param {number} value
     */
    setTargetTension(value) {
      this.targetTension = clamp(value, 0, 1);
    }

    /**
     * Adds an angular velocity impulse to both coupled bobbin nodes.
     * @param {number} impulse Radians per second.
     */
    applyAngularImpulse(impulse) {
      for (const node of this.nodes) {
        node.angularVelocity = clamp(node.angularVelocity + impulse, -8, 8);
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
        totalRevolutions: this.totalRevolutions,
        isInteracting: this.isInteracting,
        isMouseWinding: this.isMouseWinding,
        isKeyboardWinding: this.isKeyboardWinding,
        hoveredNodeId: this.hoveredNodeId,
        selectedNodeId: this.selectedNodeId,
        activeNodeId: this.activeNodeId,
        nodes: this.nodes.map((n) => ({
          id: n.id,
          rotation: n.rotation,
          angularVelocity: n.angularVelocity,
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
     * Advances bobbin rotation, thread tension smoothing, and winding progress.
     * @param {number} dt
     */
    update(dt) {
      const windingActive = this.isInteracting;

      // Smoothly interpolate thread tension toward target
      const tensionRate = windingActive ? 7.5 : 3.5;
      this.threadTension +=
        (this.targetTension - this.threadTension) * Math.min(1, dt * tensionRate);
      this.threadTension = clamp(this.threadTension, 0, 1);

      const targetVelocity = windingActive
        ? this.bobbinCfg.INTERACT_ANGULAR_VELOCITY
        : this.bobbinCfg.BASE_ANGULAR_VELOCITY;

      const dragStep = this._dragAngularDelta;
      this._dragAngularDelta = 0;

      for (const node of this.nodes) {
        const isHovered = this.hoveredNodeId === node.id;
        const isSelected = this.selectedNodeId === node.id;
        const isActive = this.activeNodeId === node.id && windingActive;

        node.hoverAmount += ((isHovered || isActive ? 1 : 0) - node.hoverAmount) * Math.min(1, dt * 12);
        node.selectedAmount += ((isSelected ? 1 : 0) - node.selectedAmount) * Math.min(1, dt * 12);
        node.activeAmount += ((isActive ? 1 : 0) - node.activeAmount) * Math.min(1, dt * 14);

        node.angularVelocity +=
          (targetVelocity - node.angularVelocity) * Math.min(1, dt * 7);

        node.rotation += node.angularVelocity * dt + dragStep * 0.65;
      }

      // Advance winding progress continuously from coupled rotation (no spool depletion)
      const meanDeltaRotation =
        ((this.nodes[0].angularVelocity + this.nodes[1].angularVelocity) * 0.5) * dt +
        Math.abs(dragStep) * 0.65;
      const revDelta = Math.abs(meanDeltaRotation) / (Math.PI * 2);

      this.totalRevolutions += revDelta;
      this.windingProgress = (this.windingProgress + revDelta * this.bobbinCfg.WINDING_RATE * Math.PI * 2) % 1;
    }

    /**
     * Renders mounting brackets, connected thread paths, rotating bobbin nodes,
     * and unobtrusive control prompts inside the Forge Workbay.
     * @param {CanvasRenderingContext2D} ctx
     * @param {number} elapsed
     */
    render(ctx, elapsed) {
      const [nodeA, nodeB] = this.nodes;

      this._drawSupportBridge(ctx, nodeA, nodeB);
      this._drawThreadPaths(ctx, nodeA, nodeB, elapsed);
      this._drawBobbinNode(ctx, nodeA, elapsed);
      this._drawBobbinNode(ctx, nodeB, elapsed);
      this._drawControlHint(ctx);
    }

    /**
     * Draws a subtle forged iron cross-bar & stanchion mounts anchoring both nodes
     * to the workbay backplate.
     * @param {CanvasRenderingContext2D} ctx
     * @param {object} nodeA
     * @param {object} nodeB
     */
    _drawSupportBridge(ctx, nodeA, nodeB) {
      ctx.save();

      // Rear iron axle bar connecting the two mounting bosses
      const barGrad = ctx.createLinearGradient(0, nodeA.y - 11, 0, nodeA.y + 11);
      barGrad.addColorStop(0, '#3e3531');
      barGrad.addColorStop(0.5, '#251e1c');
      barGrad.addColorStop(1, '#140f0e');

      ctx.fillStyle = barGrad;
      ctx.fillRect(nodeA.x, nodeA.y - 9, nodeB.x - nodeA.x, 18);
      ctx.strokeStyle = 'rgba(216, 155, 75, 0.16)';
      ctx.lineWidth = 1;
      ctx.strokeRect(nodeA.x, nodeA.y - 9, nodeB.x - nodeA.x, 18);

      // Center tension guide collar on bridge
      const midX = (nodeA.x + nodeB.x) * 0.5;
      const midY = (nodeA.y + nodeB.y) * 0.5;
      EmberBobbin.ForgePrimitives.traceChamferedRect(ctx, midX - 18, midY - 14, 36, 28, 4);
      ctx.fillStyle = '#2b2320';
      ctx.fill();
      ctx.strokeStyle = 'rgba(216, 155, 75, 0.28)';
      ctx.stroke();

      // Node mounting backplates
      for (const node of [nodeA, nodeB]) {
        ctx.beginPath();
        ctx.arc(node.x, node.y, node.outerRadius + 10, 0, Math.PI * 2);
        ctx.fillStyle = '#1b1412';
        ctx.fill();
        ctx.strokeStyle = 'rgba(185, 174, 164, 0.16)';
        ctx.lineWidth = 1.5;
        ctx.stroke();
      }

      ctx.restore();
    }

    /**
     * Draws upper and lower glowing ember thread paths connecting the two nodes,
     * visually responding to threadTension and windingProgress.
     * @param {CanvasRenderingContext2D} ctx
     * @param {object} nodeA
     * @param {object} nodeB
     * @param {number} elapsed
     */
    _drawThreadPaths(ctx, nodeA, nodeB, elapsed) {
      const dx = nodeB.x - nodeA.x;
      const dy = nodeB.y - nodeA.y;
      const dist = Math.hypot(dx, dy) || 1;
      const nx = -dy / dist;
      const ny = dx / dist;

      const rA = nodeA.windingRadius;
      const rB = nodeB.windingRadius;

      // Slack decreases as threadTension increases from 0 -> 1
      const slack = Math.max(0, 1 - this.threadTension);
      const vibration =
        this.threadTension > 0.6
          ? Math.sin(elapsed * 42) * (this.threadTension - 0.6) * 2.2
          : 0;

      const paths = [
        {
          // Upper filament path
          ax: nodeA.x - nx * rA,
          ay: nodeA.y - ny * rA,
          bx: nodeB.x - nx * rB,
          by: nodeB.y - ny * rB,
          sag: slack * 16 + vibration,
          flowDir: 1,
        },
        {
          // Lower return filament path
          ax: nodeA.x + nx * rA,
          ay: nodeA.y + ny * rA,
          bx: nodeB.x + nx * rB,
          by: nodeB.y + ny * rB,
          sag: slack * 24 - vibration * 0.7,
          flowDir: -1,
        },
      ];

      ctx.save();

      for (const path of paths) {
        const ctrlX = (path.ax + path.bx) * 0.5;
        const ctrlY = (path.ay + path.by) * 0.5 + path.sag;

        // Outer ember glow halo
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        ctx.strokeStyle = `rgba(255, 112, 24, ${(0.28 + this.threadTension * 0.32).toFixed(3)})`;
        ctx.lineWidth = 8 + this.threadTension * 3;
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
        ctx.lineWidth = 2.8;
        ctx.beginPath();
        ctx.moveTo(path.ax, path.ay);
        ctx.quadraticCurveTo(ctrlX, ctrlY, path.bx, path.by);
        ctx.stroke();

        // White-hot inner core line
        ctx.strokeStyle = `rgba(255, 246, 206, ${(0.45 + this.threadTension * 0.45).toFixed(3)})`;
        ctx.lineWidth = 1.1;
        ctx.beginPath();
        ctx.moveTo(path.ax, path.ay);
        ctx.quadraticCurveTo(ctrlX, ctrlY, path.bx, path.by);
        ctx.stroke();

        // Traveling ember beads showing active winding flow between nodes
        const beadCount = 3;
        for (let i = 0; i < beadCount; i++) {
          const baseT = (this.windingProgress + i / beadCount) % 1;
          const t = path.flowDir > 0 ? baseT : 1 - baseT;
          const invT = 1 - t;
          const px = invT * invT * path.ax + 2 * invT * t * ctrlX + t * t * path.bx;
          const py = invT * invT * path.ay + 2 * invT * t * ctrlY + t * t * path.by;

          ctx.fillStyle = this.palette.emberCore;
          ctx.beginPath();
          ctx.arc(px, py, 2.2, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      ctx.restore();
    }

    /**
     * Draws an individual forged-iron & ember-wound bobbin node with visible rotation,
     * selection reticle, and active winding glow feedback.
     * @param {CanvasRenderingContext2D} ctx
     * @param {object} node
     * @param {number} elapsed
     */
    _drawBobbinNode(ctx, node, elapsed) {
      const {
        x,
        y,
        outerRadius,
        windingRadius,
        coreRadius,
        rotation,
        hoverAmount,
        selectedAmount,
        activeAmount,
      } = node;
      const pulse = 0.86 + 0.14 * Math.sin(elapsed * 2.8 + (node.id === 'hearth' ? 1.2 : 0));

      ctx.save();
      ctx.translate(x, y);

      // Additive ember surge aura when actively winding this node
      if (activeAmount > 0.02) {
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        const activePulse = 0.88 + 0.12 * Math.sin(elapsed * 12);
        const surge = ctx.createRadialGradient(0, 0, coreRadius, 0, 0, (outerRadius + 30) * activePulse);
        surge.addColorStop(0, `rgba(255, 195, 82, ${(0.28 * activeAmount).toFixed(3)})`);
        surge.addColorStop(0.65, `rgba(255, 96, 22, ${(0.24 * activeAmount).toFixed(3)})`);
        surge.addColorStop(1, 'rgba(255, 60, 10, 0)');
        ctx.fillStyle = surge;
        ctx.beginPath();
        ctx.arc(0, 0, outerRadius + 30, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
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

        // 4 subtle forged reticle ticks around the selected spool
        const tickDist = outerRadius + 15;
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

      // Glowing wound ember coil ring around the spool (constant fullness)
      ctx.save();
      const coilGrad = ctx.createRadialGradient(0, 0, coreRadius, 0, 0, windingRadius + 4);
      coilGrad.addColorStop(0, '#9e2608');
      coilGrad.addColorStop(0.55, activeAmount > 0.3 ? '#ff9836' : '#ff7d20');
      coilGrad.addColorStop(0.85, activeAmount > 0.3 ? '#ffe89e' : '#ffcf6e');
      coilGrad.addColorStop(1, '#d8450c');
      ctx.fillStyle = coilGrad;
      ctx.beginPath();
      ctx.arc(0, 0, windingRadius, 0, Math.PI * 2);
      ctx.fill();

      // Concentric glowing filament wrap lines
      ctx.strokeStyle = `rgba(255, 240, 190, ${((0.55 + activeAmount * 0.35) * pulse).toFixed(3)})`;
      ctx.lineWidth = 1.2;
      for (let wr = coreRadius + 4; wr < windingRadius - 1; wr += 4.5) {
        ctx.beginPath();
        ctx.arc(0, 0, wr, 0, Math.PI * 2);
        ctx.stroke();
      }
      ctx.restore();

      // Rotating forged-iron bobbin wheel (outer flange, spokes, notches)
      ctx.save();
      ctx.rotate(rotation);

      // Outer forged iron rim
      ctx.strokeStyle = '#362e2b';
      ctx.lineWidth = 9;
      ctx.beginPath();
      ctx.arc(0, 0, outerRadius - 4.5, 0, Math.PI * 2);
      ctx.stroke();

      // Rim bronze highlight ring
      ctx.strokeStyle =
        activeAmount > 0.25 || hoverAmount > 0.2 || selectedAmount > 0.5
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

      // 6 rotating spoked struts + rim rivets so rotation is unmistakably clear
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

        // Rim stud / notch (first spoke marked in bright gold for rotation reference)
        ctx.fillStyle = i === 0 ? this.palette.emberCore : this.palette.goldTrim;
        ctx.beginPath();
        ctx.arc(outerRadius - 4.5, 0, i === 0 ? 3.2 : 2.3, 0, Math.PI * 2);
        ctx.fill();

        ctx.restore();
      }

      // Central iron & brass axle hub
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

      // Hexagonal axle keyway in center (rotates with wheel)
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

      // Subtle node nameplate & selection/active badge beneath spool
      const keyTag = node.id === 'cinder' ? '[1]' : '[2]';
      ctx.font = `600 10px ${this.fonts.UI}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle =
        activeAmount > 0.2 || selectedAmount > 0.5 || hoverAmount > 0.2
          ? this.palette.emberCore
          : 'rgba(196, 180, 165, 0.62)';
      ctx.fillText(`${keyTag} ${node.label}`, 0, outerRadius + 28);

      if (selectedAmount > 0.45) {
        ctx.font = `600 9px ${this.fonts.UI}`;
        ctx.fillStyle = activeAmount > 0.25 ? this.palette.emberHot : 'rgba(216, 155, 75, 0.85)';
        ctx.fillText(activeAmount > 0.25 ? 'WINDING' : 'ACTIVE NODE', 0, outerRadius + 43);
      }

      ctx.restore();
    }

    /**
     * Draws an unobtrusive control legend along the lower rim of the Forge Workbay.
     * @param {CanvasRenderingContext2D} ctx
     */
    _drawControlHint(ctx) {
      const { x, y, width, height } = this.playableArea;
      ctx.save();
      ctx.font = `500 11px ${this.fonts.UI}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = 'rgba(196, 180, 165, 0.56)';
      ctx.fillText(
        'SELECT: CLICK NODE / 1-2 / A-D / TAB   ·   WIND: HOLD CLICK, DRAG OR HOLD SPACE / W / UP',
        x + width * 0.5,
        y + height - 20
      );
      ctx.restore();
    }
  }

  EmberBobbin.CinderHearthBobbin = CinderHearthBobbin;
})(window);
