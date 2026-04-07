const express = require("express");
const axios = require("axios");
const Jimp = require("jimp");
const jsQR = require("jsqr");

const app = express();
app.use(express.json());

// 🔥 ดึงจาก Render
const TOKEN = process.env.TELEGRAM_TOKEN;
const API_KEY = process.env.HAVESLIP_KEY;

let usedRef = [];

app.post("/webhook", async (req, res) => {
  const message = req.body.message;

  if (!message || !message.photo) return res.sendStatus(200);

  const chat_id = message.chat.id;

  try {
    const file_id = message.photo.pop().file_id;

    const fileRes = await axios.get(
      `https://api.telegram.org/bot${TOKEN}/getFile?file_id=${file_id}`
    );

    const file_path = fileRes.data.result.file_path;

    const imageUrl = `https://api.telegram.org/file/bot${TOKEN}/${file_path}`;
    const image = await Jimp.read(imageUrl);

    const { data, width, height } = image.bitmap;

    const code = jsQR(new Uint8ClampedArray(data), width, height);

    if (!code) {
      await sendText(chat_id, "❌ ไม่พบ QR Code");
      return res.sendStatus(200);
    }

    const qrData = code.data;

    const verify = await axios.post(
      "https://api.haveslip.com/verify",
      { qrData },
      {
        headers: { "x-api-key": API_KEY }
      }
    );

    const result = verify.data;

    if (!result.success) {
      await sendText(chat_id, "❌ สลิปปลอม");
      return res.sendStatus(200);
    }

    if (usedRef.includes(result.refNbr)) {
      await sendText(chat_id, "❌ สลิปนี้ถูกใช้แล้ว");
      return res.sendStatus(200);
    }

    usedRef.push(result.refNbr);

    await sendText(chat_id,
      `✅ สลิปถูกต้อง
💰 ${result.amount} บาท
👤 ${result.sender?.name || "-"}`
    );

  } catch (err) {
    console.log(err.message);
    await sendText(chat_id, "❌ เกิดข้อผิดพลาด");
  }

  res.sendStatus(200);
});

async function sendText(chat_id, text) {
  await axios.post(`https://api.telegram.org/bot${TOKEN}/sendMessage`, {
    chat_id,
    text
  });
}

// 🔥 Render ใช้ PORT นี้
const PORT = process.env.PORT || 3000;
app.listen(PORT, () => {
  console.log("Server running on port " + PORT);
});