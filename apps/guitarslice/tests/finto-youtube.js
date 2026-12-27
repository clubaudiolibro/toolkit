/* Finto lettore di YouTube per le prove: stesso modo di comportarsi della IFrame API per ciò che serve,
   compreso il difetto di seekTo, che fa partire un video mai avviato. */
(() => {
  const DURATA = 120;
  class Player {
    constructor(posto, o) {
      this.o = o; this.stato = 5; this.t = 0; this.da = 0; this.rate = 1; this.volume = 100;
      this.el = document.createElement('div');
      this.el.id = 'finto-video';
      this.el.style.background = '#333';
      this.el.textContent = o.videoId;
      posto.replaceWith(this.el);
      window.__yt = this;
      setTimeout(() => o.events.onReady({ target: this }), 200);
    }
    cambia(s) { this.t = this.getCurrentTime(); this.da = performance.now(); this.stato = s; setTimeout(() => this.o.events.onStateChange({ data: s }), 20); }
    getCurrentTime() { return this.stato === 1 ? Math.min(DURATA, this.t + (performance.now() - this.da) / 1000 * this.rate) : this.t; }
    getDuration() { return DURATA; }
    getPlayerState() { return this.stato; }
    playVideo() { if (this.stato !== 1) this.cambia(1); }
    pauseVideo() { if (this.stato === 1) this.cambia(2); }
    seekTo(s) { this.t = s; this.da = performance.now(); if (this.stato === 5 || this.stato === -1 || this.stato === 0) this.cambia(1), this.t = s; }
    getAvailablePlaybackRates() { return [0.25, 0.5, 0.75, 1, 1.25, 1.5, 1.75, 2]; }
    getPlaybackRate() { return this.rate; }
    setPlaybackRate(r) { if (r === this.rate) return; this.t = this.getCurrentTime(); this.da = performance.now(); this.rate = r; this.o.events.onPlaybackRateChange({ data: r }); }
    getVolume() { return this.volume; }
    setVolume(v) { this.volume = v; }
    destroy() { this.stato = -1; this.el.remove(); }
  }
  window.YT = { Player };
  window.onYouTubeIframeAPIReady?.();
})();
