// 🗣 classcode.net/pos: every word on the screens. Customers: English, Thai, Japanese. Staff: English, Thai.
export const LANGS = { en: 'EN', th: 'ไทย', ja: '日本語' };

export const T = {
  en: {
    test: 'TEST ONLY: payment is pretend and nothing is charged.', start: 'Touch a curtain to order', dine_in: 'Eat here', takeout: 'Takeaway', staff: 'Staff', star: 'Recommended', soldout: 'Sold out',
    order: 'Your order', empty: 'Nothing here yet. Tap a dish and it lands here.', change: 'Change', more: 'Add more dishes', total: 'Total', see: 'See my order', topay: 'Pay', restart: 'Start over',
    add: 'Add', close: 'Close', noodles: 'How firm should the noodles be?', extras: 'Add to your bowl', less: 'One less', plus: 'One more',
    payTitle: 'Pretend payment', payHint: 'Pick a way to try. No real money moves.', cash: 'Cash', qr: 'QR code', card: 'Card', fakeQr: 'Not a real QR code', fakeQr2: 'The PromptPay code would show here.', fakeCard: 'Not a real card reader', fakeCard2: 'The customer would tap their card here.',
    pretend: 'Pretend to pay', cashHint: 'Tap the pretend money to put it in the slot.', inserted: 'Money in', left: 'Still to pay', change2: 'Change', back$: 'Give the money back', get: 'Get my ticket', back: 'Back to my order',
    printing: 'Printing your ticket…', take: 'Take your ticket', give: 'Give it to our staff. Keep the small part with your number.', show: 'Show this ticket to our staff', noprint: 'The printer isn’t answering', noprint2: 'Please show this screen to our staff.', nopaper: 'No paper came out? Show this screen to our staff.', thanks: 'Thank you! Enjoy your meal.',
    print: 'Print my ticket', done: 'Finish', next: (n) => `Ready for the next customer in ${n}`, still: 'Are you still there?', still2: (n) => `Your order clears in ${n} seconds.`, here: 'I’m still ordering', added: (n) => `${n} added`,
  },
  th: {
    test: 'ทดสอบเท่านั้น: จ่ายเงินสมมติ ไม่มีการเก็บเงินจริง', start: 'แตะม่านเพื่อเริ่มสั่ง', dine_in: 'ทานที่ร้าน', takeout: 'กลับบ้าน', staff: 'พนักงาน', star: 'แนะนำ', soldout: 'หมด',
    order: 'รายการของคุณ', empty: 'ยังไม่มีรายการ แตะเมนูเพื่อเริ่มสั่ง', change: 'เปลี่ยน', more: 'เพิ่มเมนูอื่น', total: 'รวม', see: 'ดูรายการ', topay: 'จ่ายเงิน', restart: 'เริ่มใหม่',
    add: 'เพิ่ม', close: 'ปิด', noodles: 'อยากได้เส้นแบบไหน', extras: 'เพิ่มท็อปปิ้ง', less: 'ลดหนึ่ง', plus: 'เพิ่มหนึ่ง',
    payTitle: 'การจ่ายเงินสมมติ', payHint: 'เลือกวิธีที่อยากลอง ไม่มีการใช้เงินจริง', cash: 'เงินสด', qr: 'คิวอาร์', card: 'บัตร', fakeQr: 'ไม่ใช่คิวอาร์จริง', fakeQr2: 'คิวอาร์พร้อมเพย์จะแสดงตรงนี้', fakeCard: 'ไม่ใช่เครื่องรับบัตรจริง', fakeCard2: 'ลูกค้าจะแตะบัตรตรงนี้',
    pretend: 'สมมติว่าจ่ายแล้ว', cashHint: 'แตะเงินสมมติเพื่อใส่ในช่อง', inserted: 'ใส่เงินแล้ว', left: 'ยังขาดอีก', change2: 'เงินทอน', back$: 'คืนเงิน', get: 'รับตั๋ว', back: 'กลับไปที่รายการ',
    printing: 'กำลังพิมพ์ตั๋ว…', take: 'รับตั๋วของคุณ', give: 'ยื่นตั๋วให้พนักงาน และเก็บส่วนเล็กที่มีหมายเลขไว้', show: 'แสดงตั๋วนี้ให้พนักงาน', noprint: 'เครื่องพิมพ์ไม่ตอบสนอง', noprint2: 'กรุณาแสดงหน้าจอนี้ให้พนักงาน', nopaper: 'ไม่มีตั๋วออกมา? แสดงหน้าจอนี้ให้พนักงาน', thanks: 'ขอบคุณ ขอให้อร่อยกับอาหารมื้อนี้',
    print: 'พิมพ์ตั๋ว', done: 'เสร็จแล้ว', next: (n) => `พร้อมสำหรับลูกค้าคนต่อไปใน ${n}`, still: 'ยังอยู่ไหม', still2: (n) => `รายการจะถูกล้างใน ${n} วินาที`, here: 'ยังสั่งอยู่', added: (n) => `เพิ่ม ${n} แล้ว`,
  },
  ja: {
    test: 'テスト専用：お支払いは練習で、料金は発生しません。', start: 'のれんを押してご注文ください', dine_in: '店内', takeout: 'お持ち帰り', staff: 'スタッフ', star: 'おすすめ', soldout: '売切',
    order: 'ご注文', empty: 'まだ何もありません。料理を押すとここに入ります。', change: '変更', more: '料理を追加', total: '合計', see: '注文を見る', topay: 'お支払い', restart: '最初から',
    add: '追加', close: '閉じる', noodles: '麺のかたさ', extras: 'トッピング', less: '1つ減らす', plus: '1つ増やす',
    payTitle: '練習用のお支払い', payHint: '方法を選んでください。本物のお金は動きません。', cash: '現金', qr: 'QRコード', card: 'カード', fakeQr: '本物のQRコードではありません', fakeQr2: 'ここにPromptPayのコードが出ます。', fakeCard: '本物のカード端末ではありません', fakeCard2: 'ここにカードをタッチします。',
    pretend: '支払ったことにする', cashHint: '練習用のお金を押して入れてください。', inserted: '投入金額', left: '不足', change2: 'おつり', back$: '返金する', get: '食券を受け取る', back: '注文に戻る',
    printing: '食券を印刷中…', take: '食券をお取りください', give: 'スタッフにお渡しください。番号の控えはお持ちください。', show: 'この食券をスタッフにお見せください', noprint: 'プリンターが応答しません', noprint2: 'この画面をスタッフにお見せください。', nopaper: '紙が出ないときは、この画面をスタッフにお見せください。', thanks: 'ありがとうございます。ごゆっくりどうぞ。',
    print: '食券を印刷', done: '終了', next: (n) => `あと${n}秒で次のお客様へ`, still: 'ご注文を続けますか？', still2: (n) => `あと${n}秒で注文が消えます。`, here: '続ける', added: (n) => `${n}を追加しました`,
  },
};

const STAFF = {
  en: {
    pinNew: 'Choose a staff PIN', pinNew2: '4 numbers. Customers can’t open the staff side without it.', pinAgain: 'Type the same PIN again', pinAsk: 'Staff PIN', pinAsk2: 'This side is for staff.', pinBad: 'That PIN isn’t right.', pinDiff: 'The two PINs were different. Start again.', pinWait: (n) => `Too many tries. Wait ${n} seconds.`,
    forgot: 'Forgot the PIN?', forgot2: 'To set a new one, an owner signs in to ClassCode again on this device. This signs it out now.', forgotGo: 'Sign out and reset the PIN', forgotFail: 'Couldn’t sign out. Check the internet, then try again.', cancel: 'Cancel',
    dishes: 'Dishes', extras: 'Extras', orders: 'Tickets', settings: 'Settings', lock: 'Back to customers', addDish: 'Add a dish', addExtra: 'Add an extra', on: 'On sale', off: 'Sold out', edit: 'Edit',
    name: 'Name in English', nameTh: 'Name in Thai', nameJa: 'Name in Japanese', optional: '(optional)', price: 'Price in baht', cat: 'Where it goes', pic: 'Picture', photo: 'Use a photo', unphoto: 'Remove the photo', askNoodles: 'Ask how firm the noodles should be', askExtras: 'Offer extras', askStar: 'Show as recommended',
    save: 'Save', del: 'Delete', del2: 'Tap again to delete', needName: 'Type a name first.', needPrice: 'Type a price from 0 to 99,999.', saved: 'Saved', full: 'Not saved: this device has no space left. Try removing a photo.', badPhoto: 'That picture couldn’t be opened.', last: 'Keep at least one dish.',
    noOrders: 'No tickets today yet.', sum: (n, t) => `${n} ${n === 1 ? 'ticket' : 'tickets'} today, ${t} in pretend payments`, again: 'Print again', collect: 'Mark as served', collected: 'Served', undo: 'Not served',
    auto: 'Print a ticket after every payment', way: 'Which printer', wayWindow: 'This device’s print window', wayWindow2: 'Works with any printer this device can use. An iPad needs an AirPrint printer. You press Print each time.', wayUsb: 'USB receipt printer', wayUsb2: 'Prints straight away with no window. For Chrome on Android or Mac.', noUsb: 'This browser can’t reach a USB printer. An iPad or iPhone never can.', connect: 'Connect the printer', connected: 'Printer connected', notConnected: 'No printer connected', connectFail: 'No printer was connected. On Windows its driver blocks this: use the print window.',
    paper: 'Paper', p80: '80 mm roll', p58: '58 mm roll', pa4: 'A4', test: 'Print a test ticket', testFail: 'The printer didn’t answer. Check the cable, power and paper.', sound: 'Sounds', full2: 'Full screen', newPin: 'Change the PIN',
    copy: 'Menu copy', copy2: 'Changes are kept on this device only. Save a copy to put the same menu on another one.', saveCopy: 'Save a copy', loadCopy: 'Load a copy', badCopy: 'That file isn’t a Mendowa menu copy.', loaded: 'Menu loaded', reset: 'Put the sample menu back', reset2: 'Tap again: your changes will be lost',
  },
  th: {
    pinNew: 'ตั้งรหัสพนักงาน', pinNew2: 'ตัวเลข 4 หลัก ลูกค้าจะเข้าส่วนพนักงานไม่ได้ถ้าไม่มีรหัส', pinAgain: 'พิมพ์รหัสเดิมอีกครั้ง', pinAsk: 'รหัสพนักงาน', pinAsk2: 'ส่วนนี้สำหรับพนักงาน', pinBad: 'รหัสไม่ถูกต้อง', pinDiff: 'รหัสไม่ตรงกัน เริ่มใหม่อีกครั้ง', pinWait: (n) => `ลองหลายครั้งเกินไป รอ ${n} วินาที`,
    forgot: 'ลืมรหัส?', forgot2: 'ถ้าจะตั้งรหัสใหม่ เจ้าของต้องเข้าสู่ระบบ ClassCode บนเครื่องนี้อีกครั้ง ตอนนี้เครื่องจะออกจากระบบ', forgotGo: 'ออกจากระบบและล้างรหัส', forgotFail: 'ออกจากระบบไม่สำเร็จ ตรวจอินเทอร์เน็ตแล้วลองใหม่', cancel: 'ยกเลิก',
    dishes: 'เมนู', extras: 'ท็อปปิ้ง', orders: 'ตั๋ว', settings: 'ตั้งค่า', lock: 'กลับหน้าลูกค้า', addDish: 'เพิ่มเมนู', addExtra: 'เพิ่มท็อปปิ้ง', on: 'ขายอยู่', off: 'หมด', edit: 'แก้ไข',
    name: 'ชื่อภาษาอังกฤษ', nameTh: 'ชื่อภาษาไทย', nameJa: 'ชื่อภาษาญี่ปุ่น', optional: '(ไม่ใส่ก็ได้)', price: 'ราคา (บาท)', cat: 'หมวด', pic: 'รูป', photo: 'ใช้รูปถ่าย', unphoto: 'ลบรูปถ่าย', askNoodles: 'ถามความนุ่มของเส้น', askExtras: 'มีท็อปปิ้งให้เลือก', askStar: 'แสดงเป็นเมนูแนะนำ',
    save: 'บันทึก', del: 'ลบ', del2: 'แตะอีกครั้งเพื่อลบ', needName: 'ใส่ชื่อก่อน', needPrice: 'ใส่ราคา 0 ถึง 99,999', saved: 'บันทึกแล้ว', full: 'บันทึกไม่ได้ พื้นที่ในเครื่องเต็ม ลองลบรูปถ่าย', badPhoto: 'เปิดรูปนี้ไม่ได้', last: 'ต้องมีอย่างน้อยหนึ่งเมนู',
    noOrders: 'วันนี้ยังไม่มีตั๋ว', sum: (n, t) => `วันนี้ ${n} ตั๋ว รวม ${t} (สมมติ)`, again: 'พิมพ์ซ้ำ', collect: 'เสิร์ฟแล้ว', collected: 'เสิร์ฟแล้ว', undo: 'ยังไม่เสิร์ฟ',
    auto: 'พิมพ์ตั๋วทุกครั้งหลังจ่ายเงิน', way: 'เครื่องพิมพ์', wayWindow: 'หน้าต่างพิมพ์ของเครื่องนี้', wayWindow2: 'ใช้กับเครื่องพิมพ์ที่เครื่องนี้ใช้ได้ iPad ต้องใช้เครื่องพิมพ์ AirPrint และต้องกดพิมพ์ทุกครั้ง', wayUsb: 'เครื่องพิมพ์ใบเสร็จ USB', wayUsb2: 'พิมพ์ทันที ไม่มีหน้าต่าง ใช้กับ Chrome บน Android หรือ Mac', noUsb: 'เบราว์เซอร์นี้ใช้เครื่องพิมพ์ USB ไม่ได้ iPad และ iPhone ใช้ไม่ได้', connect: 'เชื่อมต่อเครื่องพิมพ์', connected: 'เชื่อมต่อแล้ว', notConnected: 'ยังไม่ได้เชื่อมต่อเครื่องพิมพ์', connectFail: 'เชื่อมต่อไม่ได้ บน Windows ไดรเวอร์จะกันไว้ ให้ใช้หน้าต่างพิมพ์แทน',
    paper: 'กระดาษ', p80: 'ม้วน 80 มม.', p58: 'ม้วน 58 มม.', pa4: 'A4', test: 'พิมพ์ตั๋วทดสอบ', testFail: 'เครื่องพิมพ์ไม่ตอบสนอง ตรวจสาย ไฟ และกระดาษ', sound: 'เสียง', full2: 'เต็มจอ', newPin: 'เปลี่ยนรหัส',
    copy: 'สำเนาเมนู', copy2: 'การแก้ไขเก็บไว้ในเครื่องนี้เท่านั้น บันทึกสำเนาเพื่อใช้เมนูเดียวกันบนเครื่องอื่น', saveCopy: 'บันทึกสำเนา', loadCopy: 'เปิดสำเนา', badCopy: 'ไฟล์นี้ไม่ใช่สำเนาเมนู Mendowa', loaded: 'เปิดเมนูแล้ว', reset: 'กลับไปใช้เมนูตัวอย่าง', reset2: 'แตะอีกครั้ง: การแก้ไขจะหายไป',
  },
};
export const staffWords = (lang) => STAFF[lang] || STAFF.en;
