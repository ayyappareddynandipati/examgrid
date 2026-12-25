# Features

[Back to the README](../README.md)

## Admin (`/dashboard/admin`)

- **Home** – totals for rooms, exams and students.
- **Exam day (live)** – the control room during an exam session (see [Exam day](#exam-day)).
- **Rooms** and **Exam schedules** – add, edit, delete, import from Excel and export.
- **Seat allocation** – upload students (one row per exam), pick an exam and a room type, and allocate. Rows that can't be registered are listed with the reason. Allocations can be cleared or exported.
- **Mixed seating** – seat several exams of one session together (see [Mixed seating](#mixed-seating)).
- **Faculty duty** – Smart Allocate picks from everyone with an invigilator login, or from an Excel staff list you upload. New duties replace the old ones in one step, so a failed save changes nothing. Duties can also be added by hand. The view-only demo shows a preview.
- **Users** – create logins one at a time or from Excel. Each user must replace the first password.
- **Send mails** – count the students who were absent or reported for malpractice in a session. Sending email is turned off.

## Invigilator (`/dashboard/invigilator`)

- The assigned room, its papers and its seat chart. Each line of the chart is one real row of the room (A1–A10, B1–B10, …), and an empty seat stays empty. A desktop screen shows all ten seats; on phones and tablets only the chart scrolls sideways.
- **Scan hall ticket** with the camera or a photo: shows the student's name and seat. Fake codes, other sessions and wrong rooms are refused with the reason.
- Mark students present or absent and report malpractice, for their own room, from 30 minutes before the session until it ends. After that, only the admin can change a record.
- Export the attendance report to Excel.
- One-tap **help requests** to the exam cell, and a notice if the exam moves to another room.

## Student (`/dashboard/student`)

- Every registered exam, with room, seat and the invigilator's name once they are set.
- A hall ticket PDF with a signed QR code for each coming exam.
- **Find your exam hall** – walking directions to the student's own room or any building. The text comes from `src/components/Data/roomData.json`; replace it with your own buildings.

## Mixed seating

Seating each exam in its own rooms puts students with the same paper side by side. When other exams share the selected exam's date and session, the seat allocation page lists them so they can be seated together.

- Seats are filled in rows of ten (A1–A10, B1–B10, …). Each seat gets the paper with the most students left that differs from the seat to its left and the seat in front, so two equal papers form a checkerboard.
- When papers are uneven, spare seats stay empty instead of putting the same paper together. One more room is used if that helps.
- If a clash can't be avoided, everyone is still seated and the result says how many same-paper pairs there are.
- Running it again replaces the earlier seating of those exams.

One team of invigilators looks after a shared room. They see all its students, and attendance is saved against each student's own exam.

## Exam day

**Live board.** Every room in use, with its exam, invigilators, student count, absentees and malpractice reports. It refreshes every 10 seconds. Rooms that need help are outlined in red and listed first.

**Help requests.** Answer sheets, a student who is unwell, malpractice, a question paper issue, relief, or other. The exam cell marks a request *On my way* or *Resolved*, and the invigilator sees it within 15 seconds.

**Emergency room swap.** The board lists the free rooms that can seat everyone, nearest first: same block, then closest floor, then the smallest that fits. One confirmation moves the students (with the same seat numbers), the duty, the attendance and the open help requests. The student and invigilator pages show the new room. Swaps are not emailed, so announce them too.

## How invigilators are assigned automatically

Staff are shuffled, and nobody gets two rooms in one session.

| Students in the room | Faculty | Lab technicians |
|---|---|---|
| up to 24 | 1 | 0 |
| 25–36 | 1 | 1 |
| more than 36 | 1 | 2 |
