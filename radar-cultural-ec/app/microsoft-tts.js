/**
 * MicrosoftTTSEngine
 * Supports two Microsoft reading engines:
 * 1. "webspeech": System / Edge Microsoft voices via window.speechSynthesis
 *    (prioritizes "Microsoft ... Online (Natural)" and local Microsoft SAPI voices).
 * 2. "azure": Official Microsoft Azure AI Speech Neural TTS REST API (SSML).
 */
(function (global) {
  'use strict';

  const AZURE_NEURAL_VOICES = [
    { name: 'es-ES-ElviraNeural', label: 'Elvira (Español España - Neural)', lang: 'es-ES' },
    { name: 'es-ES-AlvaroNeural', label: 'Álvaro (Español España - Neural)', lang: 'es-ES' },
    { name: 'es-MX-DaliaNeural', label: 'Dalia (Español México - Neural)', lang: 'es-MX' },
    { name: 'es-MX-JorgeNeural', label: 'Jorge (Español México - Neural)', lang: 'es-MX' },
    { name: 'es-CO-SalomeNeural', label: 'Salomé (Español Colombia - Neural)', lang: 'es-CO' },
    { name: 'es-AR-ElenaNeural', label: 'Elena (Español Argentina - Neural)', lang: 'es-AR' },
    { name: 'en-US-AriaNeural', label: 'Aria (English US - Neural)', lang: 'en-US' },
    { name: 'en-US-JennyNeural', label: 'Jenny (English US - Neural)', lang: 'en-US' },
    { name: 'en-US-GuyNeural', label: 'Guy (English US - Neural)', lang: 'en-US' },
    { name: 'en-GB-SoniaNeural', label: 'Sonia (English UK - Neural)', lang: 'en-GB' }
  ];

  const GOOGLE_CLOUD_VOICES = [
    { name: 'es-US-Chirp3-HD-Aoede', label: 'Aoede (Español Latam - Chirp 3 HD)', lang: 'es-US' },
    { name: 'es-US-Chirp3-HD-Leda', label: 'Leda (Español Latam - Chirp 3 HD)', lang: 'es-US' },
    { name: 'es-US-Neural2-A', label: 'Latam Femenina (es-US-Neural2-A)', lang: 'es-US' },
    { name: 'es-US-Neural2-B', label: 'Latam Masculina (es-US-Neural2-B)', lang: 'es-US' },
    { name: 'es-ES-Chirp3-HD-Aoede', label: 'Aoede (Español España - Chirp 3 HD)', lang: 'es-ES' },
    { name: 'es-ES-Neural2-A', label: 'España Femenina (es-ES-Neural2-A)', lang: 'es-ES' },
    { name: 'es-ES-Neural2-B', label: 'España Masculina (es-ES-Neural2-B)', lang: 'es-ES' },
    { name: 'en-US-Chirp3-HD-Aoede', label: 'Aoede (English US - Chirp 3 HD)', lang: 'en-US' },
    { name: 'en-US-Neural2-F', label: 'US Femenina (en-US-Neural2-F)', lang: 'en-US' }
  ];

  function escapeXml(text) {
    return text
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&apos;');
  }

  class MicrosoftTTSEngine {
    constructor(options = {}) {
      this.engine = options.engine || 'webspeech'; // 'webspeech' | 'azure' | 'google'
      this.lang = options.lang || 'es';
      this.rate = options.rate || 1.0;
      this.pitch = options.pitch || 1.0;
      this.voiceName = options.voiceName || '';
      this.azureKey = options.azureKey || '';
      this.azureRegion = options.azureRegion || 'eastus';
      this.azureVoice = options.azureVoice || 'es-CO-SalomeNeural';
      this.googleKey = options.googleKey || '';
      this.googleVoice = options.googleVoice || 'es-US-Neural2-A';

      this.blocks = [];
      this.currentIndex = 0;
      this.currentChunkIndex = 0;
      this.usingWebSpeech = false;
      this.isPlaying = false;
      this.isPaused = false;
      this.audioEl = null;
      this.currentUtterance = null;
      this.prefetchedAudio = null;
      this.utteranceToken = 0;
      this.notifiedFreeFallback = false;

      this.onBlockChange = options.onBlockChange || (() => {});
      this.onProgress = options.onProgress || (() => {});
      this.onStateChange = options.onStateChange || (() => {});
      this.onError = options.onError || (() => {});
    }

    setBlocks(elements) {
      this.stop();
      this.blocks = Array.from(elements).filter((el) => (el.textContent || '').trim().length > 0);
      this.currentIndex = 0;
    }

    getAvailableWebVoices(preferredLang = 'es-CO') {
      if (!('speechSynthesis' in window)) return [];
      const voices = window.speechSynthesis.getVoices() || [];
      const langPrefix = preferredLang ? preferredLang.slice(0, 2).toLowerCase() : 'es';

      return voices
        .slice()
        .sort((a, b) => {
          const score = (v) => {
            let s = 0;
            if (/microsoft/i.test(v.name)) s += 100;
            if (/natural|online/i.test(v.name)) s += 50;
            if (/^es[-_]CO$/i.test(v.lang)) s += 40;
            else if (v.lang.toLowerCase().startsWith(langPrefix)) s += 20;
            if (/salom[eé]/i.test(v.name)) s += 30;
            return s;
          };
          const diff = score(b) - score(a);
          return diff !== 0 ? diff : a.name.localeCompare(b.name);
        });
    }

    static getAzureVoices() {
      return AZURE_NEURAL_VOICES;
    }

    static getGoogleVoices() {
      return GOOGLE_CLOUD_VOICES;
    }

    updateSettings(settings) {
      const prevRate = this.rate;
      const prevVoice = this.voiceName;
      const prevEngine = this.engine;
      const prevPitch = this.pitch;
      const prevAzureVoice = this.azureVoice;
      const prevGoogleVoice = this.googleVoice;

      Object.assign(this, settings);

      if (this.prefetchedAudio && this.prefetchedAudio.url) {
        URL.revokeObjectURL(this.prefetchedAudio.url);
      }
      this.prefetchedAudio = null;

      const changed =
        this.rate !== prevRate ||
        this.pitch !== prevPitch ||
        this.voiceName !== prevVoice ||
        this.engine !== prevEngine ||
        this.azureVoice !== prevAzureVoice ||
        this.googleVoice !== prevGoogleVoice;

      if (this.isPlaying && !this.isPaused && changed) {
        this.cancelCurrentPlayback();
        if (this.usingWebSpeech || this.engine === 'webspeech') {
          const token = this.utteranceToken;
          setTimeout(() => {
            if (token !== this.utteranceToken || !this.isPlaying || this.isPaused) return;
            this.speakCurrent(this.currentChunkIndex);
          }, 25);
        } else {
          this.speakCurrent(0);
        }
      }
    }

    play(startIndex = null) {
      if (this.blocks.length === 0) return;

      const wasWebSpeechActive = this.isPlaying && this.usingWebSpeech;

      if (startIndex !== null && startIndex >= 0 && startIndex < this.blocks.length) {
        this.cancelCurrentPlayback();
        this.currentIndex = startIndex;
        this.currentChunkIndex = 0;
      } else if (this.isPaused) {
        this.resume();
        return;
      } else {
        this.currentChunkIndex = 0;
      }

      this.isPlaying = true;
      this.isPaused = false;
      this.onStateChange({ isPlaying: true, isPaused: false, index: this.currentIndex });

      if (wasWebSpeechActive && startIndex !== null) {
        const playToken = ++this.utteranceToken;
        setTimeout(() => {
          if (playToken !== this.utteranceToken || !this.isPlaying || this.isPaused) return;
          this.speakCurrent();
        }, 25);
        return;
      }

      this.speakCurrent();
    }

    pause() {
      if (!this.isPlaying || this.isPaused) return;
      this.isPaused = true;
      this.utteranceToken++;

      if (this.usingWebSpeech && 'speechSynthesis' in window) {
        window.speechSynthesis.cancel();
      } else if (this.audioEl) {
        this.audioEl.pause();
      }
      this.onStateChange({ isPlaying: true, isPaused: true, index: this.currentIndex });
    }

    resume() {
      if (!this.isPaused) return;
      this.isPaused = false;

      if (this.usingWebSpeech && 'speechSynthesis' in window) {
        this.onStateChange({ isPlaying: true, isPaused: false, index: this.currentIndex });
        this.speakCurrent(this.currentChunkIndex);
        return;
      } else if (this.audioEl) {
        this.audioEl.play().catch((err) => this.onError(err.message));
      }
      this.onStateChange({ isPlaying: true, isPaused: false, index: this.currentIndex });
    }

    stop() {
      this.utteranceToken++;
      this.cancelCurrentPlayback();
      this.isPlaying = false;
      this.isPaused = false;
      this.currentIndex = 0;
      this.onBlockChange(-1, null);
      this.onStateChange({ isPlaying: false, isPaused: false, index: 0 });
    }

    next() {
      if (this.currentIndex + 1 < this.blocks.length) {
        this.play(this.currentIndex + 1);
      } else {
        this.stop();
      }
    }

    prev() {
      const target = Math.max(0, this.currentIndex - 1);
      this.play(target);
    }

    cancelCurrentPlayback() {
      this.utteranceToken++;
      this.currentUtterance = null;
      if ('speechSynthesis' in window) {
        window.speechSynthesis.cancel();
      }
      if (this.audioEl) {
        this.audioEl.pause();
        if (this.audioEl.src && this.audioEl.src.startsWith('blob:')) {
          URL.revokeObjectURL(this.audioEl.src);
        }
        this.audioEl = null;
      }
      if (this.prefetchedAudio && this.prefetchedAudio.url) {
        URL.revokeObjectURL(this.prefetchedAudio.url);
      }
      this.prefetchedAudio = null;
    }

    getBlockText(el) {
      if (!el) return '';
      if (typeof el.querySelector !== 'function' || !el.querySelector('.fr-postit')) {
        return (el.textContent || '').replace(/\s+/g, ' ').trim();
      }
      const clone = el.cloneNode(true);
      clone.querySelectorAll('.fr-postit').forEach((n) => n.remove());
      return (clone.textContent || '').replace(/\s+/g, ' ').trim();
    }

    speakCurrent(startChunk = 0) {
      if (!this.isPlaying || this.currentIndex >= this.blocks.length) {
        this.stop();
        return;
      }

      const block = this.blocks[this.currentIndex];
      const text = this.getBlockText(block);
      if (!text) {
        this.currentIndex++;
        this.currentChunkIndex = 0;
        this.speakCurrent();
        return;
      }

      this.onBlockChange(this.currentIndex, block);
      this.onStateChange({ isPlaying: true, isPaused: false, index: this.currentIndex });

      const token = ++this.utteranceToken;

      if (this.engine === 'azure' && this.azureKey) {
        this.usingWebSpeech = false;
        this.speakWithRemoteAudio(text, token, 'azure', block);
      } else if (this.engine === 'google' && this.googleKey) {
        this.usingWebSpeech = false;
        this.speakWithRemoteAudio(text, token, 'google', block);
      } else {
        this.usingWebSpeech = true;
        let targetLang = this.lang || 'es';
        if (this.engine === 'azure' && !this.azureKey) {
          targetLang = (this.azureVoice || 'es-CO').split('-').slice(0, 2).join('-');
        } else if (this.engine === 'google' && !this.googleKey) {
          targetLang = (this.googleVoice || 'es-US').split('-').slice(0, 2).join('-');
        }
        this.speakWithWebSpeech(text, token, targetLang, startChunk, block);
      }
    }

    splitIntoChunks(text, maxLen = 220) {
      if (text.length <= maxLen) return [text];
      const sentences = text.match(/[^.!?]+[.!?]*\s*/g) || [text];
      const chunks = [];
      let current = '';
      for (const s of sentences) {
        if ((current + s).length > maxLen && current) {
          chunks.push(current.trim());
          current = s;
        } else {
          current += s;
        }
      }
      if (current.trim()) chunks.push(current.trim());
      return chunks.length > 0 ? chunks : [text];
    }

    speakWithWebSpeech(text, token, targetLang = null, startChunk = 0, block = null) {
      if (!('speechSynthesis' in window)) {
        this.onError('Web Speech API no está disponible en este navegador.');
        this.stop();
        return;
      }

      const langHint = targetLang || this.lang || 'es';
      const voices = this.getAvailableWebVoices(langHint);
      let chosenVoice = null;
      if (this.engine === 'webspeech' && this.voiceName) {
        chosenVoice = voices.find((v) => v.name === this.voiceName) || null;
      }
      if (!chosenVoice && voices.length > 0) {
        chosenVoice = voices[0];
      }

      const chunks = this.splitIntoChunks(text);
      const chunkOffsets = [];
      let cursor = 0;
      for (const chunk of chunks) {
        const idx = text.indexOf(chunk, cursor);
        const offset = idx >= 0 ? idx : cursor;
        chunkOffsets.push(offset);
        cursor = offset + chunk.length;
      }

      let chunkIdx = Math.min(startChunk || 0, Math.max(0, chunks.length - 1));
      this.currentChunkIndex = chunkIdx;
      let triedLocalFallback = false;

      const speakNextChunk = () => {
        if (token !== this.utteranceToken || !this.isPlaying || this.isPaused) return;
        if (chunkIdx >= chunks.length) {
          this.currentUtterance = null;
          this.currentIndex++;
          this.currentChunkIndex = 0;
          this.speakCurrent();
          return;
        }
        this.currentChunkIndex = chunkIdx;

        const baseOffset = chunkOffsets[chunkIdx] || 0;
        this.onProgress({
          index: this.currentIndex,
          block,
          charIndex: baseOffset,
          textLength: text.length
        });

        const utter = new SpeechSynthesisUtterance(chunks[chunkIdx]);
        this.currentUtterance = utter;
        if (chosenVoice) {
          utter.voice = chosenVoice;
          utter.lang = chosenVoice.lang;
        } else {
          utter.lang = langHint;
        }
        utter.rate = this.rate;
        utter.pitch = this.pitch;

        utter.onboundary = (ev) => {
          if (token !== this.utteranceToken || !this.isPlaying || this.isPaused) return;
          if (typeof ev.charIndex === 'number') {
            this.onProgress({
              index: this.currentIndex,
              block,
              charIndex: baseOffset + ev.charIndex,
              textLength: text.length
            });
          }
        };

        utter.onend = () => {
          if (token !== this.utteranceToken || !this.isPlaying) return;
          this.currentUtterance = null;
          chunkIdx++;
          speakNextChunk();
        };

        utter.onerror = (event) => {
          if (token !== this.utteranceToken) return;
          if (event.error === 'interrupted' || event.error === 'canceled') return;
          if (!triedLocalFallback && chosenVoice && !chosenVoice.localService) {
            const langPrefix = String(langHint || 'es').slice(0, 2).toLowerCase();
            const localFallback =
              voices.find((v) => v.localService && v.lang.toLowerCase().startsWith(langPrefix)) ||
              voices.find((v) => v.localService) ||
              null;
            if (localFallback) {
              triedLocalFallback = true;
              chosenVoice = localFallback;
              this.currentUtterance = null;
              setTimeout(() => speakNextChunk(), 50);
              return;
            }
          }
          this.currentUtterance = null;
          this.onError(`Error de lectura (${event.error})`);
          this.stop();
        };

        if (window.speechSynthesis.paused) {
          window.speechSynthesis.resume();
        }
        if (window.speechSynthesis.speaking || window.speechSynthesis.pending) {
          window.speechSynthesis.cancel();
          setTimeout(() => {
            if (token !== this.utteranceToken || !this.isPlaying || this.isPaused) return;
            window.speechSynthesis.speak(utter);
          }, 45);
        } else {
          window.speechSynthesis.speak(utter);
        }
      };

      speakNextChunk();
    }

    async fetchAzureAudio(text) {
      const region = this.azureRegion || 'eastus';
      const voice = this.azureVoice || 'es-ES-ElviraNeural';
      const lang = voice.split('-').slice(0, 2).join('-') || 'es-ES';
      const ratePct = Math.round((this.rate - 1) * 100);
      const rateStr = `${ratePct >= 0 ? '+' : ''}${ratePct}%`;
      const pitchPct = Math.round((this.pitch - 1) * 50);
      const pitchStr = `${pitchPct >= 0 ? '+' : ''}${pitchPct}%`;

      const ssml = `<speak version="1.0" xmlns="http://www.w3.org/2001/10/synthesis" xml:lang="${lang}">` +
        `<voice name="${voice}">` +
        `<prosody rate="${rateStr}" pitch="${pitchStr}">${escapeXml(text)}</prosody>` +
        `</voice></speak>`;

      const response = await fetch(`https://${region}.tts.speech.microsoft.com/cognitiveservices/v1`, {
        method: 'POST',
        headers: {
          'Ocp-Apim-Subscription-Key': this.azureKey,
          'Content-Type': 'application/ssml+xml',
          'X-Microsoft-OutputFormat': 'audio-24khz-48kbitrate-mono-mp3',
          'User-Agent': 'FocusReaderExtension'
        },
        body: ssml
      });

      if (!response.ok) {
        throw new Error(`Azure TTS HTTP ${response.status}: verifica tu clave y región.`);
      }

      const blob = await response.blob();
      return URL.createObjectURL(blob);
    }

    async fetchGoogleAudio(text) {
      const voiceName = this.googleVoice || 'es-US-Neural2-A';
      const languageCode = voiceName.split('-').slice(0, 2).join('-') || 'es-US';
      const isChirp = /chirp/i.test(voiceName);

      const audioConfig = {
        audioEncoding: 'MP3',
        speakingRate: this.rate
      };
      if (!isChirp) {
        audioConfig.pitch = (this.pitch - 1) * 10;
      }

      const response = await fetch(
        `https://texttospeech.googleapis.com/v1/text:synthesize?key=${encodeURIComponent(this.googleKey)}`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            input: { text },
            voice: { languageCode, name: voiceName },
            audioConfig
          })
        }
      );

      if (!response.ok) {
        const errData = await response.json().catch(() => ({}));
        throw new Error(errData?.error?.message || `Google TTS HTTP ${response.status}`);
      }

      const data = await response.json();
      const bin = atob(data.audioContent);
      const bytes = new Uint8Array(bin.length);
      for (let i = 0; i < bin.length; i++) {
        bytes[i] = bin.charCodeAt(i);
      }
      return URL.createObjectURL(new Blob([bytes], { type: 'audio/mpeg' }));
    }

    async speakWithRemoteAudio(text, token, provider, block = null) {
      const fetcher = provider === 'google' ? (t) => this.fetchGoogleAudio(t) : (t) => this.fetchAzureAudio(t);
      try {
        let audioUrl;
        if (this.prefetchedAudio && this.prefetchedAudio.index === this.currentIndex) {
          audioUrl = this.prefetchedAudio.url;
          this.prefetchedAudio = null;
        } else {
          audioUrl = await fetcher(text);
        }

        if (token !== this.utteranceToken || !this.isPlaying) {
          URL.revokeObjectURL(audioUrl);
          return;
        }

        const nextIdx = this.currentIndex + 1;
        if (nextIdx < this.blocks.length) {
          const nextText = (this.blocks[nextIdx].textContent || '').replace(/\s+/g, ' ').trim();
          if (nextText) {
            fetcher(nextText)
              .then((url) => {
                if (token === this.utteranceToken && this.isPlaying) {
                  this.prefetchedAudio = { index: nextIdx, url };
                } else {
                  URL.revokeObjectURL(url);
                }
              })
              .catch(() => {});
          }
        }

        const audio = new Audio(audioUrl);
        this.audioEl = audio;

        audio.ontimeupdate = () => {
          if (token !== this.utteranceToken || !this.isPlaying || this.isPaused || !audio.duration) return;
          const ratio = Math.min(1, Math.max(0, audio.currentTime / audio.duration));
          this.onProgress({
            index: this.currentIndex,
            block,
            charIndex: Math.floor(ratio * text.length),
            textLength: text.length
          });
        };

        audio.onended = () => {
          URL.revokeObjectURL(audioUrl);
          if (token !== this.utteranceToken || !this.isPlaying) return;
          this.currentIndex++;
          this.speakCurrent();
        };

        audio.onerror = () => {
          URL.revokeObjectURL(audioUrl);
          if (token !== this.utteranceToken) return;
          this.onError(`Error reproduciendo audio de ${provider === 'google' ? 'Google Cloud' : 'Microsoft Azure'}.`);
          this.stop();
        };

        await audio.play();
      } catch (err) {
        if (token !== this.utteranceToken) return;
        this.onError(err.message || `Error conectando con ${provider === 'google' ? 'Google Cloud' : 'Microsoft Azure'} TTS.`);
        this.stop();
      }
    }
  }

  global.MicrosoftTTSEngine = MicrosoftTTSEngine;
})(window);
