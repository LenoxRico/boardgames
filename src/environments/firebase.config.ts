/**
 * ============================================================================
 * CONFIGURACIÓN DE FIREBASE PARA SALAS MULTIJUGADOR REMOTAS
 * ============================================================================
 * 
 * Sigue estos sencillos pasos para habilitar el modo de sala remota:
 * 
 * 1. Crea un proyecto en Firebase:
 *    - Ve a https://console.firebase.google.com/
 *    - Haz clic en "Agregar proyecto" y asígnale un nombre (ej. "Hitster Companion").
 * 
 * 2. Habilita Autenticación Anónima (Anonymous Auth):
 *    - En el menú lateral izquierdo, ve a "Compilación" > "Authentication".
 *    - En la pestaña "Método de acceso" (Sign-in method), activa "Anónimo" (Anonymous).
 *    - Guarda los cambios. (Esto permite que los celulares se identifiquen sin login ni contraseñas).
 * 
 * 3. Crea la base de datos Firestore:
 *    - En el menú lateral izquierdo, ve a "Compilación" > "Firestore Database".
 *    - Haz clic en "Crear base de datos", selecciona tu región más cercana.
 *    - En la pestaña "Reglas" (Rules), copia y pega las reglas definidas en el archivo:
 *      `firestore.rules` de la raíz de este proyecto.
 * 
 * 4. Registra tu aplicación Web y copia las credenciales:
 *    - En Configuración del Proyecto (icono de engranaje ⚙️) > "General".
 *    - Desplázate hacia abajo hasta "Tus apps" y haz clic en el icono Web (</>).
 *    - Asigna un apodo a la app (ej. "Hitster Web").
 *    - Copia los valores del objeto `firebaseConfig` y pégalos en las constantes a continuación.
 * ============================================================================
 */

export interface FirebaseConfigSchema {
  apiKey: string;
  authDomain: string;
  projectId: string;
  storageBucket?: string;
  messagingSenderId?: string;
  appId: string;
}

/**
 * Reemplaza estos valores con los de tu proyecto de Firebase Console:
 */
export const firebaseConfig: FirebaseConfigSchema = {
  apiKey: 'AIzaSyB9KdoOVGvoxD1arUIfpBH4qKIxknwTWks',
  authDomain: 'hitster-companion.firebaseapp.com',
  projectId: 'hitster-companion',
  storageBucket: 'hitster-companion.firebasestorage.app',
  messagingSenderId: '227782655314',
  appId: '1:227782655314:web:ba58de1787186118c60e8b',
};

/**
 * Verifica si Firebase ha sido configurado con credenciales válidas y no de plantilla.
 */
export function isFirebaseConfigured(): boolean {
  return (
    Boolean(firebaseConfig.apiKey) &&
    !firebaseConfig.apiKey.includes('PEGA_AQUI') &&
    Boolean(firebaseConfig.projectId) &&
    !firebaseConfig.projectId.includes('PEGA_AQUI')
  );
}
