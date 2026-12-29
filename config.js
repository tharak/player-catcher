// Everything you might want to change for the joke lives here.
window.GAME_CONFIG = {
  difficulty: 1,           // 0.7 is kind, 1.3 is a real gaming group
  weekSeconds: 2,          // how long one in-game week lasts
  weeksUntilTheEnd: 52,    // the campaign dies after this many Saturdays

  // Shouted while dodging the net
  dodge: [
    "Saturday's bad",
    "This week is rough",
    "What about next month?",
    "I have a dentist thing",
    "Let me check at home first",
    "Didn't see the poll",
    "Maybe. Like, 60%",
    "Only after the 15th",
    "Work trip!",
    "Can't, in-laws",
    "It's my cousin's wedding",
    "I'm free Thursday!",
    "Can we do it online?",
    "I'm on a long rest",
    "Rolled a 1 on availability",
    "I'll confirm later",
    "My cat has a thing",
    "Just play without me",
    "New phone, who's this?",
    "I'm moving that day",
  ],

  // Said when a confirmed player backs out
  escape: [
    "Something came up!",
    "Sorry, forgot I have a thing",
    "Actually I can't",
    "Oh, THAT Saturday",
    "I double-booked",
    "Kid has a fever",
    "Working late, sorry",
    "Next week for sure",
    "I thought it was online",
  ],

  // Said when caught
  caught: [
    "Fine, I'm in",
    "OK, Saturday works",
    "Confirmed! Probably",
    "I'll bring snacks",
    "Put me down as yes",
    "Alright, alright",
  ],

  // Said by the catcher
  catcher: ["Saturday? Anyone?", "Please check the poll", "Is anybody free?", "It's just four hours!", "I prepped so much"],

  // Said when free pizza shows up
  pizza: ["Is that pizza?", "Oh, NOW I'm free", "I can stay five minutes"],

  // Extra lines for one player only. Use the photo's file name without the
  // extension, e.g.  "ana": ["I have pilates", "The baby is asleep"]
  personal: {
    "gui": ["Férias!", "I'm on vacation", "Still on vacation", "Read the note"],
    "tharak": ["It's my busy season", "I work nights in December", "Are you on the list?"],
  },
};
