export const AVATARS = [
  { id: "golnar", name: "گلنار" },
  { id: "sohrab", name: "سهراب" },
  { id: "narges", name: "نرگس" },
  { id: "kaveh", name: "کاوه" },
  { id: "shirin", name: "شیرین" },
  { id: "rostam", name: "رستم" },
  { id: "laleh", name: "لاله" },
  { id: "babak", name: "بابک" },
  { id: "yasaman", name: "یاسمن" },
  { id: "arash", name: "آرش" },
  { id: "mahtab", name: "مهتاب" },
  { id: "dariush", name: "داریوش" },
];

export function avatarById(id) {
  return AVATARS.find((item) => item.id === id) || AVATARS[0];
}

export function avatarSvg(id, size = 96) {
  const avatar = avatarById(id);
  return `<img class="avatar-img" src="/avatars/${avatar.id}.jpg?v=3" width="${size}" height="${size}" alt="${avatar.name}">`;
}
