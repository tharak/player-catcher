// Everything you might want to change for the joke lives here.
window.GAME_CONFIG = {
  difficulty: 1,           // 0.7 is kind, 1.3 is a real gaming group
  weekSeconds: 2,          // how long one in-game week lasts
  weeksUntilTheEnd: 52,    // the campaign dies after this many Saturdays

  // Shouted while dodging the net. Short ones are easier to read mid-chase.
  dodge: ["Vou levar minha vó no jujitsu", "Vou dar água pro meu peixe", "Busy!", "Can't, in-laws", "Dentist!", "Work trip!", "Maybe...", "Next month?", "Cousin's wedding", "Moving day", "Long rest", "What poll?"],

  // Said when a confirmed player backs out
  escape: ["Vou levar minha vó no jujitsu", "Vou dar água pro meu peixe", "Something came up!", "Double-booked", "Oh, THAT Saturday", "Working late"],

  // Said by the catcher
  catcher: ["Saturday?", "Anyone?", "Please..."],

  // Said when free pizza shows up
  pizza: ["Pizza?!", "NOW I'm free"],

  // Extra lines for one player only. Use the photo's file name without the
  // extension, e.g.  "ana": ["I have pilates", "The baby is asleep"]
  personal: {
    "gui": ["Férias!"],
    "tharak": ["Busy season!", "Ho ho no"],
  },
};
