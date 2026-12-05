require("dotenv").config();
const path = require("path");
const express = require("express");
const { app } = require("./server");

app.use(express.static(path.join(__dirname, "../frontend")));

const port = Number(process.env.PORT) || 3000;
app.listen(port, () => {
  console.log(`Grokipedia dev server at http://127.0.0.1:${port}`);
});