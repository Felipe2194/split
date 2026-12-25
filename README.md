<div align="center">

<img src="public/icon-192.png" width="88" alt="Split" />

# Split

**Dividí cuentas sin hacer cuentas.**

Cargá lo que gastó cada uno y Split te dice quién le transfiere a quién. Sin registrarte, sin servidores, sin publicidad.

[**Probar Split →**](https://split-hwkg4u.amplify.app) &nbsp;·&nbsp; [English](README.en.md)

<img src="docs/preview-es.png" alt="Pantallas de Split: bienvenida, lista de gastos, burbujas que dividen la cuenta y resumen por juntada" />

</div>

## Así de simple

1. **Cargá la cuenta.** Quién pagó y cuánto: “la estadía en la casa, 240.000”.
2. **Sumá a los que participan.** Arrastrás a tus amigos a la burbuja y tocás a cada uno para anotar lo que puso él: María 50.000 de bebida, Mateo 80.000 del asado.
3. **Listo.** Split reparte el total en partes iguales, te dice quién le pasa a quién (todos le pagan al que más puso, y él reparte el resto) y arma el mensaje para mandarlo al grupo de WhatsApp.

No hay cuentas de usuario ni contraseñas. Lo único que te pide al abrirla por primera vez es tu nombre, para firmar los mensajes que mandás.

## Qué hace

- **Burbujas que dividen.** La cuenta es una burbuja; arrastrás a cada amigo adentro y el total se reparte en vivo, con un efecto líquido. Si sacás a alguien, la burbuja se estira y se suelta.
- **Varios pagan, una sola cuenta.** Cada persona puede tener sus propios gastos dentro de la misma juntada (asado, bebida, nafta…), y el reparto los tiene en cuenta.
- **Quién le pasa a quién.** Para cada juntada y para todo el grupo: los que deben le pasan su parte entera al que más puso, y si alguien más puso de más, el que más puso le pasa la diferencia. Nadie que debe le paga a dos personas.
- **Mensaje listo para el grupo.** Con un toque abrís WhatsApp (o cualquier app) con el detalle: lo que puso cada uno y cuánto transfiere cada uno a quién. Se puede mandar el saldo general o el de una juntada en particular.
- **Saldos con todos.** Cuánto te deben y cuánto debés, a cada amigo, sumando todas las cuentas. Marcás una transferencia como hecha y los saldos se actualizan (y se puede deshacer).
- **Cuentas saldadas.** Cuando una juntada queda pagada, la marcás como saldada y deja de contar en los saldos.
- **Toda tu agenda.** En Android se abren tus contactos para buscarlos y elegir varios de una vez. En iPhone importás la agenda una sola vez (un archivo .vcf que exporta la app Contactos) y después buscás a cualquiera escribiendo. También se puede sumar a alguien a mano.
- **Hecha para el celular.** El teclado no empuja la pantalla, los montos se escriben con separador de miles (100.000) y todo se maneja con una mano.

## Instalala en tu teléfono

Split es una app web instalable: no pasa por la App Store ni por Google Play, se agrega desde el navegador y queda con su ícono, a pantalla completa y funcionando sin conexión.

| iPhone (Safari) | Android (Chrome) |
| --- | --- |
| Abrí [split-hwkg4u.amplify.app](https://split-hwkg4u.amplify.app), tocá **Compartir** y después **Agregar a inicio**. | Abrí [split-hwkg4u.amplify.app](https://split-hwkg4u.amplify.app) y tocá **Instalar** en el aviso de la app (o en el menú ⋮ → **Instalar app**). |

## Habla tu idioma

Split se adapta solo al idioma y al país del teléfono:

- **Idioma:** español (rioplatense), inglés o portugués. Cualquier otro idioma usa inglés.
- **Moneda:** la del país del teléfono: pesos en Argentina, reales en Brasil, euros en España, dólares en Estados Unidos, libras en el Reino Unido, etc.
- **Números y fechas:** como se escriben ahí (`100.000` en Argentina, `100,000` en Estados Unidos).

## Tus datos son tuyos

Todo queda guardado **solo en tu teléfono** (en el almacenamiento del navegador). Split no tiene servidor, no tiene cuentas y no manda tus datos a ningún lado: ni tus gastos, ni tus amigos, ni tu agenda. Si borrás los datos del navegador o desinstalás la app, se borra todo.

## Cómo se calcula

- El total de una cuenta es la suma de lo que puso cada uno. Se divide en partes iguales en números enteros; si sobra algún peso, lo absorbe quien pagó primero, así las partes siempre suman exacto.
- Para cada persona: **lo que puso − su parte**. Si es positivo, recibe; si es negativo, pone.
- Las transferencias van todas al que más tiene que recibir, y él le pasa a cada uno de los otros que pusieron de más lo que le corresponde. Así cada uno que debe hace una sola transferencia, y los que pusieron de más se arreglan entre ellos (`src/settle.ts`, con pruebas en `tests/`: `npm test`).

## Para desarrolladores

Hecha con React 19, Vite, TypeScript y Tailwind CSS 4, con componentes de [Liquid Glass UI](https://liquidglass.onemorethink.dev).

```bash
npm install
npm run dev          # http://localhost:5173
npm run dev:https    # HTTPS en el puerto 5443, para probar los contactos desde el celular
npm run build        # genera dist/
npm run i18n:check   # avisa si falta traducir algún texto
```

```
src/
  App.tsx          pantalla principal: gastos, cuentas y amigos
  SplitSheet.tsx   la cuenta con las burbujas, el editor de gastos y el resumen
  AddFriend.tsx    selector de contactos (agenda importada, contactos del sistema o a mano)
  Welcome.tsx      bienvenida que pide el nombre
  data.ts          modelo, cálculo de partes, saldos y el mensaje al grupo
  settle.ts        quién le pasa a quién para quedar a mano
  i18n.ts          idioma, moneda y formato según el teléfono
  i18n.dict.ts     textos en inglés y portugués (la clave es el texto en español)
  vcard.ts         lector de agendas .vcf (iPhone y Android)
  install.ts       instalación en Android e iPhone
public/sw.js       service worker: instalación y uso sin conexión
```

**Agregar un idioma:** sumá un diccionario en `src/i18n.dict.ts` con las mismas claves, agregá el idioma en `LANG` (`src/i18n.ts`) y corré `npm run i18n:check`.

**Despliegue:** AWS Amplify Hosting publica cada cambio en `main` como sitio estático. La configuración está en `amplify.jsonc`.

## Créditos

- Interfaz con [Liquid Glass UI](https://github.com/bilalgursen/liquid-glass) de Bilal Abdullah Gürşen (MIT). Sus archivos están en `src/components/liquid-glass`, sin modificar, con su licencia.
- Idea de dividir con burbujas inspirada en un concepto de [@heysatya_](https://x.com/heysatya_).

## Licencia

[MIT](LICENSE): podés usar, copiar y modificar Split, también para proyectos propios, manteniendo el aviso de licencia.
