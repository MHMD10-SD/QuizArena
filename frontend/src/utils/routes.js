export function homePathFor(user) {
  if (!user) return '/login';
  if (user.role === 'admin') return '/admin';
  return user.role === 'teacher' ? '/teacher' : '/student';
}
