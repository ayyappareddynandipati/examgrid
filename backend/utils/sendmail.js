// EMAIL SENDING IS TURNED OFF (free hosting: Render's free plan blocks Gmail SMTP).
// To turn it back on: uncomment the nodemailer code below, set EMAIL_ENABLED = true,
// and remove the "turned off" early returns in Sendmailsroute.js and the two notify controllers.

// import nodemailer from 'nodemailer';
// import dotenv from 'dotenv';
//
// dotenv.config();
//
// const transporter = nodemailer.createTransport({
//   service: 'gmail',
//   auth: {
//     user: process.env.EMAIL_USER, // your Gmail address
//     pass: process.env.EMAIL_PASS  // your App Password (not Gmail password)
//   }
// });

export const EMAIL_ENABLED = false;
export const EMAIL_OFF_MESSAGE = 'Email sending is turned off';

/**
 * Sends an email using Nodemailer (currently turned off).
 * @param {Object} options
 * @param {string} options.to - Recipient email
 * @param {string} options.subject - Subject line
 * @param {string} options.html - HTML content
 */
export const sendMail = async ({ to: _to, subject: _subject, html: _html }) => {
  // const mailOptions = {
  //   from: `"Exam Cell" <${process.env.EMAIL_USER}>`,
  //   to,
  //   subject,
  //   html
  // };
  //
  // return transporter.sendMail(mailOptions);
  throw new Error(EMAIL_OFF_MESSAGE);
};
