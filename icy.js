// Un lector por conexión. Los cortes de red pueden dividir incluso un carácter UTF-8.
class WnerIcy {
  constructor(metaint, bitrateKbps, onSong) {
    this.interval = Number(metaint);
    const kbps = Number(bitrateKbps);
    if (!Number.isSafeInteger(this.interval) || this.interval < 1 || this.interval > 1048576 ||
        !Number.isSafeInteger(kbps) || kbps < 1 || kbps > 1024) {
      throw new RangeError('Parámetros ICY incorrectos');
    }
    if (typeof onSong !== 'function') throw new TypeError('Se requiere onSong');
    this.onSong = onSong;
    this.bytesPerSecond = kbps * 125;
    this.audioBytes = 0;
    this.left = this.interval;
    this.meta = new Uint8Array(255 * 16);
    this.size = 0;
    this.used = 0;
    this.last = '';
    this.decoder = new TextDecoder('utf-8', { fatal: true });
  }

  get seconds() { return this.audioBytes / this.bytesPerSecond; }

  readTitle() {
    const data = this.meta.subarray(0, this.size);
    const end = data.indexOf(0);
    const text = end < 0 ? data : data.subarray(0, end);
    let fields;
    try { fields = this.decoder.decode(text); }
    catch { fields = new TextDecoder('windows-1252').decode(text); }
    const match = fields.match(/(?:^|;)\s*StreamTitle\s*=\s*'([\s\S]*?)'\s*(?:;|$)/i);
    if (!match) return;
    const label = match[1].replace(/[\x00-\x1f\x7f-\x9f\u202a-\u202e\u2066-\u2069]/g, ' ')
      .replace(/\s+/g, ' ').trim().slice(0, 512);
    if (!label || label === this.last) return;
    this.last = label;
    this.onSong({ label, seconds: this.seconds });
  }

  push(chunk) {
    if (!(chunk instanceof Uint8Array)) throw new TypeError('Se esperaba Uint8Array');
    const audio = new Uint8Array(chunk.length);
    let pos = 0, out = 0;
    while (pos < chunk.length) {
      if (this.left) {
        const n = Math.min(this.left, chunk.length - pos);
        audio.set(chunk.subarray(pos, pos + n), out);
        pos += n;
        out += n;
        this.left -= n;
        this.audioBytes += n;
      } else if (this.size === 0) {
        this.size = chunk[pos++] * 16;
        this.used = 0;
        if (!this.size) this.left = this.interval;
      } else {
        const n = Math.min(this.size - this.used, chunk.length - pos);
        this.meta.set(chunk.subarray(pos, pos + n), this.used);
        pos += n;
        this.used += n;
        if (this.used === this.size) {
          this.left = this.interval;
          this.readTitle();
          this.size = 0;
        }
      }
    }
    return audio.subarray(0, out);
  }
}
