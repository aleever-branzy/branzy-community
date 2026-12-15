export function findMessageAuthor(people, message) {
  if (!message) return null;
  if (message.userId) return people.find(person => String(person.userId) === String(message.userId)) || null;
  if (!message.userPic) return null;
  const matches = people.filter(person => person.userPic === message.userPic && (person.username || person.name) === message.userName);
  return matches.length === 1 ? matches[0] : null;
}
