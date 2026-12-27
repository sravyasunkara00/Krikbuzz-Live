// No email provider yet: in development the link is printed in the backend terminal.
let transport = async ({ to, subject, link }) => {
  if (process.env.NODE_ENV === 'production') return console.error('mail: no email provider configured');
  console.log(`\n[dev email] to ${to}: ${subject}\n${link}\n`);
};
export const setMailer = (fn) => { transport = fn; };
export const sendMail = (message) => transport(message);
export const appUrl = () => process.env.APP_URL || 'http://localhost:5173';
