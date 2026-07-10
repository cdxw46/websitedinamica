# Layer 7 Dstat para www.dstat.ch

Dstat web ligero en Go para ver requests por segundo en tiempo real. Esta version esta adaptada para Railway y usa el `PORT` que Railway inyecta automaticamente.

Basado en la idea del proyecto [`Triotion/layer7-dstat`](https://github.com/Triotion/layer7-dstat), con ajustes para despliegue directo en Railway.

## Archivos importantes en la raiz

- `go.mod`: modulo Go para que Railway detecte el proyecto como Go.
- `main.go`: servidor HTTP principal.
- `public/index.html`: dashboard web.
- `.env.example`: ejemplo local.
- `README.md`: instrucciones de Railway.

## Como cuenta requests

- `GET/POST /target`: endpoint principal para medir RPS.
- Requests a `/` tambien cuentan, porque muchos tests L7 apuntan directamente al dominio.
- Otras rutas distintas de `/api/*`, `/health` y `/favicon.ico` tambien se cuentan.
- El polling `/api/stats` y `/health` no se cuentan para no inflar las estadisticas.

Importante: solo se cuentan requests que lleguen a este servicio. Si quieres medir `www.dstat.ch`, ese dominio debe apuntar al servicio Railway de este repo.

## Railway

No necesitas Postgres ni `DATABASE_URL` para este dstat.

Railway solo necesita:

```text
PORT
```

Railway la crea automaticamente, asi que normalmente no tienes que añadir ninguna variable manual.

El repo incluye `railway.json` y `nixpacks.toml` para que Railway use Go explicitamente:

- Build: `go build -o dstat-ch .`
- Start: `./dstat-ch`
- Healthcheck: `/health`

### Dominio `www.dstat.ch`

En Railway:

1. Entra al servicio web.
2. Ve a **Settings** -> **Networking**.
3. Añade el custom domain:

```text
www.dstat.ch
```

4. Railway te dara un registro DNS, normalmente un `CNAME`.
5. En tu proveedor DNS crea ese `CNAME` para `www`.
6. Espera a que Railway marque el dominio como activo.

Cuando este activo:

- Dashboard: `https://www.dstat.ch/`
- Endpoint para contar requests: `https://www.dstat.ch/target`
- El root tambien cuenta requests: `https://www.dstat.ch/`
- API: `https://www.dstat.ch/api/stats`
- Healthcheck: `https://www.dstat.ch/health`

## Ejecutar en local

```bash
go run .
```

Abre:

```text
http://localhost:8080/
```

Prueba el contador:

```bash
curl http://localhost:8080/target
```

## Tests

```bash
go test ./...
```
