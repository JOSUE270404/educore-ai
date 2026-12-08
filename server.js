// Servidor local de EDUCORE AI.
const app = require("./src/app");

const port = Number(process.env.PORT) || 3001;

app.listen(port, () => {
  console.log(`EDUCORE AI listo en http://localhost:${port}`);
});
