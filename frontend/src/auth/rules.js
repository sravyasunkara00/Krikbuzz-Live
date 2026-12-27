// The same rules as the backend, to give quick feedback. The server still checks everything.
export function validate(values) {
  const { username, email, name, password, newPassword, confirmPassword } = values;
  if (name !== undefined && (name.trim().length < 2 || name.trim().length > 60)) return 'Name must be 2 to 60 characters';
  if (username !== undefined && !/^[a-z0-9_]{3,20}$/i.test(username)) return 'Username must be 3 to 20 letters, numbers or underscores';
  if (email !== undefined && !/^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$/.test(email.trim())) return 'Enter a valid email address';
  const chosen = newPassword ?? (confirmPassword !== undefined ? password : undefined);
  if (chosen !== undefined && (chosen.length < 8 || new TextEncoder().encode(chosen).length > 72)) return 'Password must be 8 to 72 characters';
  if (confirmPassword !== undefined && confirmPassword !== chosen) return 'Passwords do not match';
  return null;
}

const open = ['login', 'register', 'forgot', 'reset-password'];

// Decides which screen to show. Nothing protected is returned unless logged in.
export function screenFor(status, hash) {
  const [route, param = ''] = hash.replace(/^#\/?/, '').split('/');
  if (route === 'reset-password') return { screen: 'reset', token: param };
  if (status === 'loading' || status === 'offline') return { screen: status };
  if (status !== 'in') return { screen: open.includes(route) ? route : 'login' };
  if (open.includes(route)) return { screen: 'redirect' };
  if (route === 'confirm-email') return { screen: 'confirm', token: param };
  return { screen: route === 'profile' ? 'profile' : 'app' };
}
