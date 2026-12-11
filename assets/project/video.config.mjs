// The video: cards, scenes, overlays. After a change, run:  node <skill>/scripts/video/build-video.mjs <project>
// A scene starts at its mark. `cap` is the label shown as it starts (null = no label).
// A line that covers several screens is split into `pieces`: `at: ['mark', seconds]` = when the piece starts,
// `from`/`to` = its slice of the WAV (cut points printed by process-voice.sh), `text` = its caption.
export default ({ flowIntoOne, devices, stepsCard, phoneScreen }) => ({
  brand: { name: 'Acme', accent: '#2563eb', accentDark: '#1d4ed8', accentLight: '#93c5fd', deep: '#1e3a8a', ink: '#0f172a', ground: '#f4f7fa', font: 'Poppins' }, // logo: 'logo.png' (in video/assets/)
  rate: 1.2, // footage speed
  title: { kicker: 'Getting started', title: 'Invite a teammate', subtitle: 'In under a minute' },
  scenes: [
    { mark: 'c01_home', vo: 'l01-intro', cap: 'Where to start' },
    { mark: 'c01_settings', vo: 'l02-settings', cap: 'Open your settings', pieces: [
      { from: 0, to: 2.4, text: 'Open Settings from the menu.' },
      { at: ['c01_billing', -0.2], from: 2.4, text: 'Then choose Billing.' },
    ] },
  ],
  overlays: [
    // { id: 'steps', start: (c) => c.vo('vo-l01-intro').start + 1, dur: 5, ...stepsCard({ id: 'steps', title: 'Three steps', steps: [{ text: 'Open Settings', at: 0.4 }, { text: 'Add an email', at: 1.5 }] }) },
  ],
  end: { vo: 'l09-end', kicker: 'Up next', title: 'Your next steps', items: [{ n: 1, text: 'Set up your profile', at: 1.5 }], footer: 'Acme' },
  music: { src: 'assets/bgm/bed.wav', title: 0.26, underVoice: 0.05, end: 0.2 }, // or false
});
