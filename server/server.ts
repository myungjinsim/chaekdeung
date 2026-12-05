import "dotenv/config";
import createApp from "./src/app";

const PORT = Number(process.env.PORT) || 3000;
const app = createApp();

if (require.main === module) {
  app.listen(PORT, () => {
    console.log(`책등 API 서버가 ${PORT}번 포트에서 실행 중입니다.`);
  });
}

export default app;
