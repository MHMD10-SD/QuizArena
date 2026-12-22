/** State given to the login page: where to come back, unless the person chose to log out. */
export function loginState(pathname, endedSession) {
  if (endedSession?.voluntary) return null;
  return { from: pathname, userId: endedSession?.userId ?? null };
}

/**
 * Where to go after logging in: back to the interrupted page (a running quiz...), but only for
 * the person who was on it. Someone else on the same computer starts from their own home page.
 */
export function pathAfterLogin(user, state) {
  const from = state?.from;
  if (!from || from === '/login') return homePathFor(user);
  return !state.userId || state.userId === user.id ? from : homePathFor(user);
}

export function homePathFor(user) {
  if (!user) return '/login';
  if (user.role === 'admin') return '/admin';
  return user.role === 'teacher' ? '/teacher' : '/student';
}
