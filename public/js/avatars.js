export const AVATARS = [
  { id: "golnar", name: "گلنار", skin: "#e2b089", hair: "#2b1a12", cloth: "#9b2335", accent: "#f0c36a" },
  { id: "sohrab", name: "سهراب", skin: "#c68642", hair: "#1a120c", cloth: "#1f4e79", accent: "#d9a441" },
  { id: "narges", name: "نرگس", skin: "#f0c7a0", hair: "#4a2c1a", cloth: "#2f6f5e", accent: "#f3d7a1" },
  { id: "kaveh", name: "کاوه", skin: "#8d5524", hair: "#140e0a", cloth: "#7a2e1f", accent: "#e8c27a" },
  { id: "shirin", name: "شیرین", skin: "#d9a06e", hair: "#3b2416", cloth: "#6b3fa0", accent: "#f2d38a" },
  { id: "rostam", name: "رستم", skin: "#a86b3c", hair: "#24160f", cloth: "#314e3e", accent: "#d7b56d" },
  { id: "laleh", name: "لاله", skin: "#efc2a0", hair: "#5a311c", cloth: "#b23a48", accent: "#f6e0b0" },
  { id: "babak", name: "بابک", skin: "#c48a58", hair: "#1c130e", cloth: "#243b67", accent: "#e0b15a" },
  { id: "yasaman", name: "یاسمن", skin: "#e8b892", hair: "#2d1c14", cloth: "#8a4b2f", accent: "#f0d7a2" },
  { id: "arash", name: "آرش", skin: "#b87543", hair: "#17100c", cloth: "#3d5a40", accent: "#e7c57b" },
  { id: "mahtab", name: "مهتاب", skin: "#f3d0b0", hair: "#6a3b24", cloth: "#355c7d", accent: "#f4ddb0" },
  { id: "dariush", name: "داریوش", skin: "#9a6236", hair: "#20140e", cloth: "#5c2a3a", accent: "#ddb56a" },
];

export function avatarById(id) {
  return AVATARS.find((item) => item.id === id) || AVATARS[0];
}

export function avatarSvg(id, size = 96) {
  const avatar = avatarById(id);
  return `
    <svg class="avatar-svg" width="${size}" height="${size}" viewBox="0 0 96 96" aria-hidden="true">
      <circle cx="48" cy="48" r="48" fill="${avatar.cloth}"></circle>
      <circle cx="48" cy="40" r="18" fill="${avatar.skin}"></circle>
      <path d="M22 86c4-18 16-26 26-26s22 8 26 26" fill="${avatar.skin}"></path>
      <path d="M28 40c2-16 12-24 20-24s18 8 20 24c-6-8-12-10-20-10s-14 2-20 10z" fill="${avatar.hair}"></path>
      <circle cx="41" cy="40" r="2.1" fill="#2a1a0c"></circle>
      <circle cx="55" cy="40" r="2.1" fill="#2a1a0c"></circle>
      <path d="M42 48c3 3 9 3 12 0" fill="none" stroke="#8a4b32" stroke-width="1.6" stroke-linecap="round"></path>
      <circle cx="48" cy="78" r="5" fill="${avatar.accent}"></circle>
    </svg>
  `;
}
