export const MAX_FISH_NAME = 24;

const names = [
  'Mercan', 'Poyraz', 'Boncuk', 'Köpük', 'İnci', 'Çakıl', 'Limon', 'Yakamoz',
  'Badem', 'Mavi', 'Pırıltı', 'Zeytin', 'Fındık', 'Misket', 'Tarçın', 'Bulut',
  'Şeker', 'Kumru', 'Çilek', 'Çınar', 'Kıvılcım', 'Fıstık', 'Deniz', 'Karamel',
  'Yonca', 'Gölge', 'Sedef', 'Duman', 'Mandalina', 'Kuzey', 'Bal', 'Gece',
];

/** Stable for newborns and for older snapshots with no stored name. */
export function defaultFishName(uid: string): string {
  const index = Number(uid.slice(5)) - 1;
  const round = Math.floor(index / names.length);
  return names[index % names.length] + (round ? ' ' + (round + 1) : '');
}

export function validFishName(value: unknown): value is string {
  return typeof value === 'string' && value.length <= MAX_FISH_NAME
    && value === value.trim() && /[^\s\p{Cf}]/u.test(value)
    && !/[\p{Cc}\p{Cs}\u2028-\u202e\u2066-\u2069]/u.test(value);
}
