// 💳 classcode.net/pos: the machines that take money: a card machine, and a cash machine that gives change. The page
// only says how much and hears how it went; a card's number never comes near it. For now both are PRETEND, for test
// mode, and a person answers for them. A real one gets its own entry here once a web page can really reach it.
export const MACHINES = [{ id: 'test', live: false }];
export const machineById = (id) => MACHINES.find((m) => m.id === id);
export const WAIT_FOR = 60000; // no answer by then counts as `late`
export const CARD = ['approved', 'declined', 'timeout'];
export const CHANGE = ['done', 'empty', 'jammed'];
export const MONEY = [20, 50, 100, 500, 1000];

let now = null; // what a machine is busy with
const end = (said) => { if (!now) return; clearTimeout(now.timer); const { tell } = now; now = null; tell(said); };
/** One thing at a time. */
function ask(amount, late) {
  if (now || !(amount > 0)) return Promise.resolve('cancelled');
  return new Promise((tell) => { now = { tell, timer: setTimeout(end, WAIT_FOR, late) }; });
}
/** The card machine takes an amount: 'approved' · 'declined' · 'timeout' · 'cancelled'. */
export const charge = (amount) => ask(amount, 'timeout');
/** The cash machine gives change: 'done' · 'empty' · 'jammed' · 'cancelled'. */
export const payOut = (amount) => ask(amount, 'jammed');
/** What the pretend machine was told to answer. */
export const answer = (said) => { if ([...CARD, ...CHANGE, 'cancelled'].includes(said)) end(said); };
