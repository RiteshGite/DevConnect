require("dotenv").config();

express = require("express");

const cors = require("cors");

const cookieParser = require("cookie-parser");

const { connectDB } = require("./config/database");

const paymentWebhookHandler = require("./routes/paymentWebhookHandler");

const initiallizeSocket = require("./utils/socket");

const http = require("http");

app = express(); 

const allowedOrigins = [
  process.env.FRONTEND_URL,
  "http://localhost:5173",
  "https://dev-tinder-neon-pi.vercel.app",
  "http://35.171.47.132",
  "http://developerstinder.duckdns.org",
].filter(Boolean);

app.use(
  cors({
    origin: allowedOrigins,
    credentials: true,
  }),
);

app.post(
  "/payment/webhook",
  express.raw({ type: "application/json" }),
  paymentWebhookHandler,
);

app.use(cookieParser()); //helps to read the cookie

app.use(express.json()); //inbuild middleware of express to read data in the body

const authRouter = require("./routes/auth");
const profileRouter = require("./routes/profile");
const requestRouter = require("./routes/request");
const userRouter = require("./routes/user");
const paymentRouter = require("./routes/payment");
const chatRouter=require("./routes/chat");
const groupRouter = require("./routes/group");
const postRouter = require("./routes/post");
const aiRouter = require("./routes/ai");


app.use("/", authRouter);
app.use("/", profileRouter);
app.use("/", requestRouter);
app.use("/", userRouter);
app.use("/", paymentRouter);
app.use("/",chatRouter);
app.use("/", aiRouter);
app.use("/", groupRouter);
app.use("/", postRouter);

const server = http.createServer(app);

app.set("io", initiallizeSocket(server));

const PORT = process.env.PORT || 7777;
connectDB()
  .then(() => {
    console.log("Database connection estabilished....");
    server.listen(PORT, () => {
      console.log(
        "server is listening on port " + PORT + "........",
      );
    });
  })
  .catch((err) => {
    console.error("Database cannot be connected");
  });
