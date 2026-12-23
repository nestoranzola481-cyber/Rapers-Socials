import fs from 'node:fs';
import path from 'node:path';

/**
 * Generates real playable WAV boom-bap / trap Hip-Hop beat loops on disk
 * so the Boombox player and demo audio posts work offline out-of-the-box.
 */
export function ensureDemoBeats(uploadsDir) {
  const demoDir = path.join(uploadsDir, 'demo');
  fs.mkdirSync(demoDir, { recursive: true });

  const specs = [
    { filename: 'boom-bap-90.wav', bpm: 90, baseFreq: 55, style: 'boombap' },
    { filename: 'west-coast-96.wav', bpm: 96, baseFreq: 49, style: 'west' },
    { filename: 'latin-trap-130.wav', bpm: 130, baseFreq: 44, style: 'trap' },
  ];

  for (const spec of specs) {
    const filePath = path.join(demoDir, spec.filename);
    if (!fs.existsSync(filePath)) {
      const wavBuffer = synthesizeBeatWav(spec);
      fs.writeFileSync(filePath, wavBuffer);
    }
  }
}

function synthesizeBeatWav({ bpm, baseFreq, style }) {
  const sampleRate = 22050;
  const beats = 8; // 2 bars of 4/4
  const durationSec = (60 / bpm) * beats;
  const numSamples = Math.floor(sampleRate * durationSec);
  const samples = new Int16Array(numSamples);

  const beatLen = (60 / bpm) * sampleRate;
  const stepLen = beatLen / 4; // 16th notes

  for (let i = 0; i < numSamples; i++) {
    const t = i / sampleRate;
    const stepPos = (i % stepLen) / stepLen;
    const stepIdx = Math.floor(i / stepLen) % 16;
    const stepTime = (i % stepLen) / sampleRate;

    let mix = 0;

    // Kick on 0, 7, 8, 10 (or trap pattern)
    const kickSteps = style === 'trap' ? [0, 3, 6, 10, 12] : [0, 7, 8, 10];
    if (kickSteps.includes(stepIdx) && stepTime < 0.18) {
      const env = Math.exp(-stepTime * 22);
      const freq = 130 * Math.exp(-stepTime * 28) + 42;
      mix += Math.sin(2 * Math.PI * freq * stepTime) * env * 0.75;
    }

    // Snare / Clap on 4 and 12
    if ((stepIdx === 4 || stepIdx === 12) && stepTime < 0.16) {
      const env = Math.exp(-stepTime * 26);
      const noise = Math.sin(i * 12.9898) * 43758.5453;
      const white = (noise - Math.floor(noise)) * 2 - 1;
      const body = Math.sin(2 * Math.PI * 195 * stepTime) * 0.4;
      mix += (white * 0.55 + body) * env * 0.65;
    }

    // Crisp Hi-hat
    const hatSteps = style === 'trap'
      ? [0, 1, 2, 4, 5, 6, 8, 9, 10, 12, 14, 15]
      : [0, 2, 4, 6, 8, 10, 12, 14];
    if (hatSteps.includes(stepIdx) && stepTime < 0.05) {
      const env = Math.exp(-stepTime * 90);
      const n = Math.sin(i * 78.233) * 19341.12;
      const white = (n - Math.floor(n)) * 2 - 1;
      mix += white * env * 0.22;
    }

    // 808 / Funk Bassline
    const bassNotes = [1, 1, 1.189, 1, 1.334, 1.189, 1, 0.89];
    const noteFreq = baseFreq * bassNotes[Math.floor(i / (stepLen * 2)) % bassNotes.length];
    const bassEnv = 0.35 + 0.15 * (1 - stepPos);
    mix += Math.sin(2 * Math.PI * noteFreq * t) * bassEnv * 0.45;

    // West coast high synth lead
    if (style === 'west' && stepIdx % 4 === 0) {
      mix += Math.sin(2 * Math.PI * noteFreq * 8 * t) * Math.exp(-stepTime * 8) * 0.12;
    }

    const clamped = Math.max(-0.95, Math.min(0.95, mix));
    samples[i] = Math.floor(clamped * 32767);
  }

  // Build WAV header (44 bytes)
  const dataSize = samples.length * 2;
  const buffer = Buffer.alloc(44 + dataSize);
  buffer.write('RIFF', 0);
  buffer.writeUInt32LE(36 + dataSize, 4);
  buffer.write('WAVE', 8);
  buffer.write('fmt ', 12);
  buffer.writeUInt32LE(16, 16); // PCM
  buffer.writeUInt16LE(1, 20);  // linear PCM
  buffer.writeUInt16LE(1, 22);  // mono
  buffer.writeUInt32LE(sampleRate, 24);
  buffer.writeUInt32LE(sampleRate * 2, 28);
  buffer.writeUInt16LE(2, 32);
  buffer.writeUInt16LE(16, 34);
  buffer.write('data', 36);
  buffer.writeUInt32LE(dataSize, 40);
  Buffer.from(samples.buffer).copy(buffer, 44);
  return buffer;
}
