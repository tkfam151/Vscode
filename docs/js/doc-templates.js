// Ready-made documents a teacher can send for students to sign. They are
// starting points: the teacher edits the text before sending. {{class}},
// {{teacher}}, {{school}} and {{year}} are filled in when a template is chosen.

export const TEMPLATES = [
  {
    id: 'ai',
    name: 'AI Usage Agreement',
    title: 'AI Usage Agreement · {{class}}',
    requireGuardian: false,
    body: `# AI Usage Agreement

**Class:** {{class}} · **Teacher:** {{teacher}} · **{{school}}, {{year}}**

AI tools (such as ChatGPT, Gemini, Claude or Copilot) can help us learn to code, but only if we use them honestly and safely. This agreement explains how AI may be used in this class.

## ✅ I may use AI to…
- **Understand** an error message or a coding idea I'm stuck on.
- **Get hints** or a different explanation when I don't understand something.
- **Check** my own finished code and ask how it could be better, then make the changes myself.
- **Practise**, for example by asking for extra exercises or quiz questions.

## ❌ I will not…
- Hand in code, answers or writing made by AI **as if it were my own work**.
- Use AI during **tests or quizzes**, or when my teacher says an activity is "no AI".
- Paste in **personal information**: my full name, address, phone number, passwords, photos, or anyone else's details.
- Use AI to make anything **harmful, unkind, or against school rules**.

## 📝 When I use AI, I will…
1. **Say so.** I'll add a comment such as \`# I used AI to help me understand for loops\` or tell my teacher.
2. **Understand everything I hand in.** I must be able to explain every line of my code in my own words.
3. **Check what AI tells me.** AI can be wrong or make things up, so I test the code and question the answers.
4. **Follow my teacher's rules** for each task, as some tasks allow more AI help than others.

## ⚖️ If this agreement is broken
My teacher may ask me to explain or redo the work, my mark may be affected, and the school's academic honesty policy may apply.

---

By signing, I agree to use AI honestly, safely and only as described above.`,
  },
  {
    id: 'conduct',
    name: 'Coding CCA Code of Conduct',
    title: 'Code of Conduct · {{class}}',
    requireGuardian: false,
    body: `# Coding CCA Code of Conduct

**Class:** {{class}} · **Teacher:** {{teacher}} · **{{school}}, {{year}}**

To make our CCA a great place to learn, I agree to:

## 🤝 Respect
- Be kind and helpful to everyone, including people who are new to coding.
- Listen when the teacher or others are speaking, and stop when screens are locked.
- Only look at or change my own work, unless I'm asked to help.

## 💻 Look after the equipment
- Treat computers, iPads and robots carefully; no food or drinks near them.
- Tell the teacher straight away if something is broken.
- Log out and tidy up at the end of each session.

## 🧠 Learn honestly
- Try first, then ask for help (✋ Ask for help, or 🙋 Ask a teacher in ClassCode).
- Hand in my own work, and say when someone or something (like AI) helped me.

## ⏰ Be ready
- Arrive on time and tell my teacher if I will miss a session.
- Bring anything I need (charged device, headphones if asked).

---

By signing, I agree to follow this code of conduct.`,
  },
  {
    id: 'aup',
    name: 'Computer & Internet Acceptable Use',
    title: 'Computer & Internet Acceptable Use · {{class}}',
    requireGuardian: true,
    body: `# Computer & Internet Acceptable Use

**Class:** {{class}} · **Teacher:** {{teacher}} · **{{school}}, {{year}}**

ClassCode and the school's devices are for learning. When I use them I will:

- **Keep my password private** and never use someone else's account.
- **Only visit websites and use apps** that my teacher allows for the task.
- **Never share personal information** (mine or anyone else's) online.
- **Be kind online.** No bullying, rude messages, or sharing things that could upset people.
- **Not try to break things:** no hacking, getting around school filters, harmful code, or code that attacks other websites or computers.
- **Respect copyright:** only use pictures, music and code I am allowed to use, and say where they came from.
- **Tell a teacher** straight away if I see something worrying or upsetting.

I understand that teachers can see my work and activity in ClassCode, and that breaking these rules can mean losing access to devices.

---

**Parent / guardian:** by signing, you confirm you have read this with your child and agree to them using ClassCode and the school's devices in the coding CCA.`,
  },
  {
    id: 'media',
    name: 'Photo & Video Consent',
    title: 'Photo & Video Consent · {{class}}',
    requireGuardian: true,
    body: `# Photo & Video Consent

**Class:** {{class}} · **Teacher:** {{teacher}} · **{{school}}, {{year}}**

During the coding CCA we sometimes take photos or short videos of students' projects (for example robots, games and websites) to celebrate their work.

These may be used:
- in class and on school displays,
- in school newsletters and on the school's website or social media,
- in competitions or showcases the CCA enters.

We will **never** publish a student's full name with their photo without asking first.

You can change your mind at any time by telling {{teacher}}.

---

**Parent / guardian:** by signing, you agree that photos and videos of your child and their projects may be used as described above. If you do **not** agree, please do not sign, and tell {{teacher}}.`,
  },
  {
    id: 'honesty',
    name: 'Academic Honesty Pledge',
    title: 'Academic Honesty Pledge · {{class}}',
    requireGuardian: false,
    body: `# Academic Honesty Pledge

**Class:** {{class}} · **Teacher:** {{teacher}} · **{{school}}, {{year}}**

I promise that:

1. The work I hand in is **my own**.
2. If I use code, ideas or help from **someone or something else** (a friend, a website, a video, or AI), I will **say so** in a comment or tell my teacher.
3. I will **not copy** other students' work or let them copy mine.
4. I will **not use any help** during tests and quizzes unless my teacher says I can.
5. If I'm stuck, I will **ask for help** instead of copying.

I understand that ClassCode can compare students' work, and that breaking this pledge means my work may not be accepted.

---

By signing, I make this pledge.`,
  },
  {
    id: 'blank',
    name: 'Blank document',
    title: '',
    requireGuardian: false,
    body: `# Title

**Class:** {{class}} · **Teacher:** {{teacher}}

Write the document here. Markdown works: **bold**, - lists, # headings.

---

By signing, I agree to the above.`,
  },
];

/** A template with {{class}} and the others filled in. */
export function fillTemplate(t, { className = '', teacherName = '', schoolName = '' } = {}) {
  const v = { class: className, teacher: teacherName, school: schoolName || 'our school', year: String(new Date().getFullYear()) };
  const fill = (s) => s.replace(/\{\{(class|teacher|school|year)\}\}/g, (_, k) => v[k]);
  return { title: fill(t.title).replace(/^ · | · $/g, ''), body: fill(t.body), requireGuardian: t.requireGuardian };
}
