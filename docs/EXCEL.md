# Excel formats

[Back to the README](../README.md)

The first sheet of the workbook is read. Column names:

| Upload | Columns |
|---|---|
| Rooms | `room_no`, `floor_no` (`0` = ground floor, no negative floors), `block`, `capacity`, `room_type` (`Classroom`, `Lab` or `Drawing Hall`) |
| Exam schedules | `date`, `time` (`FN` or `AN`), `subject`, `subjectCode`, `department`, `semester`, `type` (`regular` or `supply`) |
| Students | `name`, `regNo`, `department`, `semester`, `examDate`, plus `email`, `subject`, `subjectCode`, `type`, and `time` when a paper is held in both sessions of a day |
| Users | `userId`, `name`, `password` (8 or more characters, only for the first sign-in), `role` (`student`, `invigilator` or `admin`) |
| Faculty | `facultyId`, `facultyName`, `email`, `designation` (`faculty` or `lab technician`) |

- **Students: one row per exam.** A student with five exams has five rows. Add the exam schedules first. A row that matches no exam is reported and not registered.
- **Register numbers can have any format.** `CS24001` in the samples is only an example. A student's user ID must be the same as their register number.
- Dates can be Excel dates or text: `yyyy-mm-dd`, `dd-mm-yyyy`, `dd/mm/yyyy`, `dd.mm.yyyy` or `21 Dec 2026`. `05/06/2026` is read day first (5 June).

## Sample files

Upload the files in `samples/` in this order on an empty database:

1. `users.xlsx` in **Users → Bulk Upload**. Each user has their own first password, such as `Welcome-CS24001`.
2. `rooms.xlsx` in **Rooms**.
3. `exams.xlsx` in **Exam schedules**.
4. `students.xlsx` in **Seat allocation**, then allocate each exam.
5. `faculty.xlsx` in **Faculty duty**. Pick 21 Dec 2026, FN, then **Smart Allocate**.

All names and emails in them are made up.
