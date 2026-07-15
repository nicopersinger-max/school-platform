# Feature Specification: School Portal CRUD Application

**Feature Branch**: `001-school-portal-crud`

**Created**: 2026-07-10

**Status**: Draft

**Input**: User description: "this is a simple crud application based on the next.js. let's use shadcn for this with tailwindcss latest version."

## Clarifications

### Session 2026-07-10

- Q: What form does a Student's assignment submission take? → A: Text-only entry — student types/pastes their answer into a text field; no file upload.
- Q: What scale is a Grade expressed in? → A: Percentage 0-100, uniform across every assignment and class.
- Q: When a Teacher creates an assignment, is it visible to students immediately, or is there a separate draft stage before publishing? → A: Immediate publish — no draft state; creating an assignment publishes it to the class right away.

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Admin manages accounts and teacher groups (Priority: P1)

An Administrator sets up and maintains the roster of people who can use the
portal: creating, updating, and removing teacher and student accounts;
organizing teachers into teacher groups; and suspending or unsuspending any
teacher or student whose access must be paused.

**Why this priority**: Nothing else in the system works without accounts.
This is the foundation every other role depends on, and it is independently
valuable — an Admin can fully manage the user base even before any class
exists.

**Independent Test**: Can be fully tested by having an Admin create a
teacher account, a student account, and a teacher group, then suspend and
unsuspend each account — verifying the roster reflects every change without
needing any class or assignment to exist yet.

**Acceptance Scenarios**:

1. **Given** an Admin is signed in, **When** they create a new teacher or
   student account with required details, **Then** the account appears in
   the roster and can sign in.
2. **Given** an Admin is signed in, **When** they create, rename, or delete
   a teacher group, **Then** the change is reflected immediately in the
   group list.
3. **Given** an active teacher or student account, **When** an Admin
   suspends it, **Then** that person can no longer sign in or perform any
   action until an Admin unsuspends the account.
4. **Given** a suspended account, **When** an Admin unsuspends it, **Then**
   the person regains normal access immediately.

---

### User Story 2 - Teacher runs classes, assignments, and grading (Priority: P2)

A Teacher creates and manages their classes, controls the class roster by
adding or removing students, publishes assignments to a class, and grades
student submissions with written feedback.

**Why this priority**: This is the core teaching workflow and the primary
reason the platform exists. It depends on accounts existing (User Story 1)
but delivers the platform's central value once available.

**Independent Test**: Can be fully tested by having a Teacher create a
class, add a student to it, publish an assignment, and — once the student
submits — grade that submission with feedback, verifying each step is
reflected for both the teacher and the enrolled student.

**Acceptance Scenarios**:

1. **Given** a Teacher is signed in, **When** they create, edit, or delete a
   class, **Then** the change is reflected in their class list.
2. **Given** a Teacher's class, **When** they add or remove a student,
   **Then** that student's enrolled-class list updates accordingly.
3. **Given** a Teacher's class, **When** they publish an assignment,
   **Then** every student enrolled in that class can see the assignment.
4. **Given** a student has submitted an assignment, **When** the Teacher
   grades the submission and adds feedback, **Then** the grade and feedback
   become visible to that student.

---

### User Story 3 - Student completes coursework (Priority: P3)

A Student views the classes they are enrolled in and the assignments
published to those classes, submits their work for an assignment, and
checks their grades and teacher feedback once graded.

**Why this priority**: This closes the loop the Teacher's workflow depends
on (a submission to grade) and is the primary value delivered to the
largest user population, but it requires User Story 2 (a class and a
published assignment) to exist first.

**Independent Test**: Can be fully tested by having a Student, already
enrolled in a class with a published assignment, submit that assignment and
later view the grade and feedback left by the teacher — independent of any
other student's activity.

**Acceptance Scenarios**:

1. **Given** a Student is signed in, **When** they open the portal,
   **Then** they see every class they are enrolled in and every assignment
   published to those classes.
2. **Given** a published assignment, **When** the Student submits their
   work, **Then** the submission is recorded and visible to the class's
   Teacher.
3. **Given** a graded submission, **When** the Student views that
   assignment, **Then** they see their grade and any feedback the Teacher
   left.

---

### User Story 4 - External analytics via School Statistics API (Priority: P4)

An external system (e.g., a school analytics dashboard) queries the
platform's statistics endpoints to retrieve average grades (overall or per
class), lists of teacher and student names, the list of all classes, and
the roster of a specific class.

**Why this priority**: This extends the platform's value to external
integrators but is not required for the core teach/learn loop to function,
so it is lower priority than Stories 1-3.

**Independent Test**: Can be fully tested by seeding classes, students, and
graded assignments, then calling each statistics endpoint and confirming
the returned figures match the underlying data — independent of any UI.

**Acceptance Scenarios**:

1. **Given** graded submissions exist across multiple classes, **When** the
   overall average-grades endpoint is called, **Then** it returns the
   correct average across all classes.
2. **Given** a specific class with graded submissions, **When** its
   average-grades endpoint is called, **Then** it returns the correct
   average for that class only.
3. **Given** teachers, students, and classes exist, **When** the
   corresponding list endpoints are called, **Then** each returns the
   complete, correct list.
4. **Given** an unauthenticated caller, **When** any statistics endpoint is
   called, **Then** access is denied.

---

### User Story 5 - Chatbot answers basic questions (Priority: P5) — Extra Credit

A signed-in user asks the in-app chatbot basic questions about their own
portal data (e.g., "what classes am I in", "what's due this week") and
receives an answer grounded in their actual data.

**Why this priority**: Explicitly called out as extra credit in the source
requirements — valuable but not required for the platform's core purpose,
and must not block or complicate delivery of Stories 1-4.

**Independent Test**: Can be fully tested by asking the chatbot a basic
question as a seeded user and confirming the answer reflects that user's
real classes/assignments/grades, with the rest of the platform unaffected
if the chatbot is disabled.

**Acceptance Scenarios**:

1. **Given** a signed-in Student with enrolled classes, **When** they ask
   the chatbot which classes they're in, **Then** the chatbot answers with
   their actual enrolled classes.
2. **Given** the chatbot is unavailable or disabled, **When** a user uses
   any other portal feature, **Then** that feature works normally.

---

### Edge Cases

- What happens when a Teacher removes a student from a class after that
  student already has submissions/grades in it? (Historical submissions
  and grades are retained for record-keeping even after removal — see
  Assumptions.)
- A suspended Teacher's existing classes, assignments, and grades remain
  visible read-only to enrolled Students (continuity for students); the
  suspended Teacher cannot make any changes until unsuspended.
- What happens if a Student attempts to submit an assignment for a class
  they are no longer enrolled in? System MUST reject the submission.
- What happens if an Admin deletes a teacher group that still has teachers
  assigned to it? System MUST require the group to be empty, or reassign
  its teachers, before deletion.
- How does the statistics API respond when a class has no graded
  submissions yet? It MUST return a defined empty/zero result rather than
  an error.

## Requirements *(mandatory)*

### Functional Requirements

- **FR-001**: System MUST support three distinct roles — Admin, Teacher,
  Student — each restricted to the actions defined for that role.
- **FR-002**: System MUST let an Admin create, view, update, and delete
  teacher and student user accounts.
- **FR-003**: System MUST let an Admin create, view, update, and delete
  teacher groups, and assign teachers to them. Teacher groups are an
  organizational/reporting label only — they MUST NOT grant shared class
  access, permission delegation, or any functional effect between the
  teachers in a group.
- **FR-004**: System MUST let an Admin suspend and unsuspend any teacher or
  student account; a suspended account MUST be blocked from signing in and
  from performing any action (creating, editing, or deleting anything)
  until unsuspended. For a suspended Teacher specifically, their existing
  classes, assignments, and grades MUST remain visible read-only to
  already-enrolled Students.
- **FR-005**: System MUST let a Teacher create, view, update, and delete
  their own classes.
- **FR-006**: System MUST let a Teacher add or remove students from a class
  they own.
- **FR-007**: System MUST let a Teacher publish assignments to a class;
  there is no draft state — creating an assignment immediately makes it
  visible to every student enrolled in that class.
- **FR-008**: System MUST let a Teacher grade a student's submission as a
  percentage (0-100) and attach written feedback, both visible to that
  student.
- **FR-009**: System MUST let a Student view every class they are enrolled
  in and every assignment published to those classes.
- **FR-010**: System MUST let a Student submit their work for a published
  assignment as text entered directly into the portal (no file upload).
- **FR-011**: System MUST let a Student view their own grades and feedback
  for graded submissions.
- **FR-012**: System MUST require every user to sign in before accessing
  any portal feature, and MUST support signing in via at least one
  third-party identity provider in addition to a direct account sign-in.
- **FR-013**: System MUST restrict every action to the signed-in user's
  role and ownership (e.g., a Teacher can only manage their own classes; a
  Student can only submit to classes they're enrolled in).
- **FR-014**: System MUST expose a School Statistics API providing: overall
  average grades, average grades for a specific class, the list of all
  teacher names, the list of all student names, the list of all classes,
  and the roster of a specific class.
- **FR-015**: System MUST require authentication for every School
  Statistics API call; no statistics endpoint is publicly accessible.
- **FR-016**: System SHOULD provide a chatbot that answers basic
  questions about a signed-in user's own portal data, scoped to that user's
  own visibility (extra credit; core Stories 1-4 MUST function fully
  whether or not this is delivered).

### Key Entities

- **User**: A person with a role (Admin, Teacher, or Student), an
  identity/sign-in credential, and — for Teachers and Students — a
  suspended/active status.
- **Teacher Group**: An organizational grouping of teachers, managed by
  Admins; a teacher can belong to a group.
- **Class**: Owned by one Teacher; has a roster of enrolled Students and a
  set of published Assignments.
- **Enrollment**: The relationship between a Student and a Class they are
  added to.
- **Assignment**: Published by a Teacher to a Class; represents work
  Students are expected to submit.
- **Submission**: A Student's submitted text for an Assignment (no file
  attachments); may carry a Grade and Feedback once reviewed by the
  Teacher.
- **Grade & Feedback**: The percentage score (0-100) and written comments a
  Teacher attaches to a Submission, visible to the submitting Student.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: An Admin can create a new account (teacher or student) and
  have that person able to sign in within 1 minute of creation.
- **SC-002**: A newly published assignment is visible to 100% of a class's
  enrolled students immediately upon publishing.
- **SC-003**: 100% of student submissions are recorded and visible to the
  owning Teacher without any manual refresh or delay perceptible to the
  user.
- **SC-004**: A Student can see their grade and feedback for a submission
  as soon as the Teacher finishes grading it, with no additional steps
  required by either party.
- **SC-005**: 100% of actions attempted by a suspended account are blocked
  until that account is unsuspended.
- **SC-006**: Aggregate figures returned by the School Statistics API match
  manually computed figures for 100% of sampled classes.
- **SC-007**: A Teacher can go from creating a class to having a gradable
  student submission in under 10 minutes of hands-on effort (create class,
  enroll student, publish assignment, student submits).

## Assumptions

- Historical submissions and grades are retained for record-keeping even
  after a student is removed from a class or a teacher/student account is
  suspended — data is preserved, only access/actions are gated.
- A class has exactly one owning Teacher for this scope; co-teaching
  (multiple teachers per class) is out of scope.
- Assignments in this scope do not require a due date/deadline; late
  submission handling is out of scope unless a future revision adds it.
- Grading is a single percentage score (0-100) plus free-text feedback per
  submission (not a multi-criteria rubric) — see Clarifications.
- "Teacher names" and "student names" in the Statistics API refer to all
  accounts of that role regardless of suspended status, since the API is
  for reporting/analytics rather than access control.
