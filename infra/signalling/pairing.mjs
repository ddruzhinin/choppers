export const validGame = game => typeof game === 'string' && /^[a-f0-9]{48}$/.test(game);
export const claimable = (room, now) => room && room.expires > now && !room.guest;
export const otherPeer = (room, sender, now) => {
  if (!room || room.expires <= now) return undefined;
  return sender === room.host ? room.guest : sender === room.guest ? room.host : undefined;
};
