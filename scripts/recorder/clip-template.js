// One clip. Copy to rec/clip-<name>.js, then:  node rec/clip-<name>.js
// Put a mark where each scene starts, and at every moment a phrase of the voice must land on.
// Start every mark with the clip's prefix (c01_), so names stay unique when clips are joined.
const { run } = require('./recorder-lib');

run({
  warm: ['/', '/settings'],            // pages the clip visits; it starts on the first one
  minSeconds: { c01_home: 8, c01_settings: 10 }, // per scene: voice length x 1.2 + 1
  scenes: async ({ page, mark, padTo, sleep, moveXY, clickOn, tryMove, settle, exact }) => {
    mark('c01_home');
    await sleep(1500);
    await tryMove('Welcome', exact('Welcome'), 30);
    await padTo('c01_home');

    mark('c01_settings');
    await clickOn(page.getByRole('link', { name: 'Settings' }));
    await settle();
    mark('c01_billing');               // the voice says "open Billing" here
    await clickOn(page.getByRole('tab', { name: 'Billing' }));
    await sleep(1500);
    await padTo('c01_settings');
  },
});
