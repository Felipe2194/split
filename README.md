# Split

App para dividir cuentas entre amigos: cada uno carga lo que gastó, las burbujas reparten el total y la app calcula quién le transfiere a quién.

- React 19 + Vite + Tailwind v4
- Componentes de [Liquid Glass UI](https://liquidglass.onemorethink.dev) (copiados en `src/components/liquid-glass`, no editar)
- Datos guardados en el teléfono (localStorage)

## Desarrollo

```bash
npm install
npm run dev          # http://localhost:5173
npm run dev:https    # HTTPS en :5443 (para el selector de contactos)
npm run build        # genera dist/
```

## Despliegue

AWS Amplify Hosting conectado a este repositorio. La configuración de build está en `amplify.yml` (Node 22, `npm ci`, `npm run build`, publica `dist/`).
