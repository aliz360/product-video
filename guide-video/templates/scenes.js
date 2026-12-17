// One entry per scene. prep() gets the screen ready (not recorded); act() is recorded.
// Helpers (h): go(path|url), settle(), sleep(ms), move(x,y,ms), to(locator,ms), click(name), park(x,y),
// mark(name, locator?), say(lineId), till(lineId, extra), at(lineId, sec), box(locator), row(text), scroll(dy), page.
// Rules: say(id) where the line starts; never click or zoom-worthy change while a line is mid-sentence unless the
// line describes it; mark('x') the moment a result is fully visible (zooms start/end on marks); till(id) before
// leaving a screen so the line finishes on the screen it describes.
module.exports = { scenes: {
  hook: {
    prep: async (h) => { await h.go('https://example.com/'); await h.park(900, 500); },
    act: async (h) => { await h.sleep(300); h.say('l01'); await h.move(700, 420, 1600); await h.till('l01', 0.3); },
  },
} };
