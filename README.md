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

AWS Amplify Hosting conectado a este repositorio. La configuración de build está en `amplify.jsonc` (Amplify Gen 3): instala con dependencias de desarrollo, corre `npm run build` y publica `dist/` como sitio estático, sin adaptador de SSR.
