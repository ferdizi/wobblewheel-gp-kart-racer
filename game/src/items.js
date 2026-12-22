// Items: the comeback engine. Trailing racers draw stronger gear,
// leaders mostly get defence, so no race is ever fully decided early.

export const ITEMS = {
  turbo:  { name: "Turbo Pepper",  icon: "🔥", color: "#e63946", blurb: "A fiery speed burst" },
  shield: { name: "Bubble Shield", icon: "🫧", color: "#4cc9f0", blurb: "Blocks one hit" },
  spark:  { name: "Spark Orb",     icon: "⚡", color: "#ffd60a", blurb: "Zaps the kart ahead" },
  peel:   { name: "Banana Peel",   icon: "🍌", color: "#ffe66d", blurb: "Drop it behind you" },
  comet:  { name: "Comet Crown",   icon: "🌟", color: "#f15bb5", blurb: "Invincible and fast" },
  magnet: { name: "Magnet Mitt",   icon: "🧲", color: "#9d4edd", blurb: "Pulls you toward the kart ahead" },
};

// position is 1..8. Weights shift hard toward comebacks at the back.
const TABLES = {
  front: [["peel", 34], ["shield", 30], ["turbo", 20], ["spark", 16]],
  mid:   [["turbo", 30], ["spark", 26], ["shield", 18], ["peel", 14], ["magnet", 12]],
  back:  [["comet", 26], ["turbo", 30], ["magnet", 22], ["spark", 22]],
};

export function rollItem(position, rng = Math.random) {
  const table = position <= 2 ? TABLES.front : position <= 5 ? TABLES.mid : TABLES.back;
  const total = table.reduce((sum, [, w]) => sum + w, 0);
  let roll = rng() * total;
  for (const [id, w] of table) { roll -= w; if (roll <= 0) return id; }
  return table[0][0];
}

export function itemLabel(id) { return id ? ITEMS[id].name : "No item"; }
