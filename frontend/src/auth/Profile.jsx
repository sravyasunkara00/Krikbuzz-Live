import { useState } from 'react';
import Form from './Form.jsx';
import { request } from '../lib/api.js';

// Shrinks a chosen image to 128px so it stays within the server's limit.
async function toAvatar(file) {
  const image = await createImageBitmap(file);
  const canvas = Object.assign(document.createElement('canvas'), { width: 128, height: 128 });
  const side = Math.min(image.width, image.height);
  canvas.getContext('2d').drawImage(image, (image.width - side) / 2, (image.height - side) / 2, side, side, 0, 0, 128, 128);
  return canvas.toDataURL('image/jpeg', 0.8);
}

const Card = ({ title, children }) => (
  <section className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm"><h2 className="mb-3 font-bold text-[#0b1f3a]">{title}</h2>{children}</section>
);

export default function Profile({ user, updateUser, logout }) {
  const [message, setMessage] = useState('');
  const save = async (body) => updateUser((await request('/profile', { method: 'PATCH', body })).data);

  async function picture(e) {
    const file = e.target.files[0];
    if (!file) return;
    try {
      await save({ avatar: await toAvatar(file) });
      setMessage('Picture updated.');
    } catch (error) {
      setMessage(error.status ? error.message : 'That file could not be read as an image.');
    }
  }

  return (
    <main className="min-h-screen bg-slate-50 text-slate-900">
      <header className="flex justify-between bg-[#0b1f3a] px-4 py-3 text-white">
        <b className="text-xl">Krikbuzz<span className="text-emerald-400"> Live</span></b>
        <a href="#home" className="text-sm">Back to dashboard</a>
      </header>
      <div className="mx-auto max-w-lg space-y-4 p-4">
        <Card title="Your profile">
          <div className="flex items-center gap-4">
            {user.avatar
              ? <img src={user.avatar} alt="Your avatar" className="h-20 w-20 rounded-full object-cover" />
              : <span className="grid h-20 w-20 place-items-center rounded-full bg-emerald-500 text-2xl font-bold">{user.username[0].toUpperCase()}</span>}
            <div className="min-w-0 break-words text-sm">
              <p className="text-base font-bold">{user.name || user.username}</p>
              <p>@{user.username}</p>
              <p>{user.email || 'No email added yet'}</p>
              <p className="text-slate-500">Member since {new Date(user.createdAt).toLocaleDateString('en-IN')}</p>
            </div>
          </div>
          <label className="mt-3 block text-sm font-semibold">Change picture
            <input type="file" accept="image/png,image/jpeg,image/webp" onChange={picture} className="mt-1 block w-full font-normal" />
          </label>
          {message && <p role="status" className="mt-2 text-sm">{message}</p>}
        </Card>
        <Card title="Edit details">
          <Form fields={[['name', 'Full name'], ['username', 'Username']]} initial={{ name: user.name ?? '', username: user.username }} submit="Save" done="Saved." onSubmit={save} />
        </Card>
        <Card title={user.email ? 'Change email' : 'Add email'}>
          <Form fields={[['email', 'New email'], ['password', 'Current password']]} submit="Send confirmation link" done="Open the confirmation link to finish."
            onSubmit={(body) => request('/profile/email', { method: 'POST', body })} />
        </Card>
        <Card title="Change password">
          <Form fields={[['currentPassword', 'Current password'], ['newPassword', 'New password'], ['confirmPassword', 'Confirm new password']]} submit="Change password" done="Password changed."
            onSubmit={(body) => request('/profile/password', { method: 'PUT', body })} />
        </Card>
        <button onClick={() => logout().catch(() => setMessage('Could not log out. Check your connection and try again.'))}
          className="w-full rounded-lg bg-[#0b1f3a] py-2 font-bold text-white">Log out</button>
        {message && <p role="status" className="text-center text-sm">{message}</p>}
      </div>
    </main>
  );
}
