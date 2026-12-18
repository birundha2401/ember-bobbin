(function (global) {
  'use strict';

  const EmberBobbin = (global.EmberBobbin = global.EmberBobbin || {});

  /**
   * Handles HTML5 Canvas initialization, responsive aspect-preserving scaling,
   * HiDPI devicePixelRatio sizing, and logical pointer coordinate conversion.
   */
  class CanvasManager {
    /**
     * @param {HTMLCanvasElement} canvas
     * @param {object} config
     */
    constructor(canvas, config) {
      if (!canvas) {
        throw new Error('CanvasManager requires a valid <canvas> element.');
      }

      const ctx = canvas.getContext('2d', { alpha: false });
      if (!ctx) {
        throw new Error('Unable to acquire 2D rendering context.');
      }

      this.canvas = canvas;
      this.ctx = ctx;
      this.logicalWidth = config.LOGICAL_WIDTH;
      this.logicalHeight = config.LOGICAL_HEIGHT;
      this.maxDpr = config.MAX_DPR || 2.5;
      this.padding = config.VIEWPORT_PADDING || 0;

      this.dpr = 1;
      this.scale = 1;
      this.cssWidth = this.logicalWidth;
      this.cssHeight = this.logicalHeight;

      this._resizeHandler = () => this.resize();
      this._resizeObserver = null;
      this._initResizeListeners();
      this.resize();
    }

    /**
     * Subscribes to window resize, DPR changes, and parent container resizing.
     */
    _initResizeListeners() {
      global.addEventListener('resize', this._resizeHandler);

      if (global.visualViewport && typeof global.visualViewport.addEventListener === 'function') {
        global.visualViewport.addEventListener('resize', this._resizeHandler);
      }

      if (typeof ResizeObserver !== 'undefined' && this.canvas.parentElement) {
        this._resizeObserver = new ResizeObserver(this._resizeHandler);
        this._resizeObserver.observe(this.canvas.parentElement);
      }
    }

    /**
     * Recalculates canvas display dimensions and HiDPI backing buffer size
     * while preserving the logical 16:9 aspect ratio.
     */
    resize() {
      const parent = this.canvas.parentElement;
      const availWidth = Math.max(1, (parent ? parent.clientWidth : global.innerWidth) - this.padding * 2);
      const availHeight = Math.max(1, (parent ? parent.clientHeight : global.innerHeight) - this.padding * 2);

      const scaleX = availWidth / this.logicalWidth;
      const scaleY = availHeight / this.logicalHeight;
      this.scale = Math.min(scaleX, scaleY);

      this.cssWidth = Math.max(1, Math.floor(this.logicalWidth * this.scale));
      this.cssHeight = Math.max(1, Math.floor(this.logicalHeight * this.scale));
      this.dpr = Math.min(global.devicePixelRatio || 1, this.maxDpr);

      const backingWidth = Math.max(1, Math.round(this.cssWidth * this.dpr));
      const backingHeight = Math.max(1, Math.round(this.cssHeight * this.dpr));

      if (this.canvas.width !== backingWidth || this.canvas.height !== backingHeight) {
        this.canvas.width = backingWidth;
        this.canvas.height = backingHeight;
        this.ctx.imageSmoothingEnabled = true;
        this.ctx.imageSmoothingQuality = 'high';
      }

      const cssW = `${this.cssWidth}px`;
      const cssH = `${this.cssHeight}px`;
      if (this.canvas.style.width !== cssW) {
        this.canvas.style.width = cssW;
      }
      if (this.canvas.style.height !== cssH) {
        this.canvas.style.height = cssH;
      }
    }

    /**
     * Resets the transform to map logical coordinates cleanly onto the backing buffer.
     * @returns {CanvasRenderingContext2D}
     */
    beginFrame() {
      const pixelRatioX = this.canvas.width / this.logicalWidth;
      const pixelRatioY = this.canvas.height / this.logicalHeight;

      this.ctx.setTransform(pixelRatioX, 0, 0, pixelRatioY, 0, 0);
      return this.ctx;
    }

    /**
     * Converts browser client coordinates (e.g. pointer events) into logical canvas coordinates.
     * @param {number} clientX
     * @param {number} clientY
     * @returns {{ x: number, y: number, inside: boolean }}
     */
    clientToLogical(clientX, clientY) {
      const rect = this.canvas.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) {
        return { x: -1, y: -1, inside: false };
      }

      const x = ((clientX - rect.left) / rect.width) * this.logicalWidth;
      const y = ((clientY - rect.top) / rect.height) * this.logicalHeight;
      const inside = x >= 0 && x <= this.logicalWidth && y >= 0 && y <= this.logicalHeight;

      return { x, y, inside };
    }

    /**
     * Updates the canvas CSS cursor.
     * @param {string} cursor
     */
    setCursor(cursor) {
      if (this.canvas.style.cursor !== cursor) {
        this.canvas.style.cursor = cursor;
      }
    }

    /**
     * Cleans up event listeners and observers.
     */
    destroy() {
      global.removeEventListener('resize', this._resizeHandler);
      if (global.visualViewport && typeof global.visualViewport.removeEventListener === 'function') {
        global.visualViewport.removeEventListener('resize', this._resizeHandler);
      }
      if (this._resizeObserver) {
        this._resizeObserver.disconnect();
        this._resizeObserver = null;
      }
    }
  }

  EmberBobbin.CanvasManager = CanvasManager;
})(window);
