import { Platform } from 'react-native';
import * as DocumentPicker from 'expo-document-picker';
import * as FileSystem from 'expo-file-system';
import * as Sharing from 'expo-sharing';
import { withAppLockSuspended } from '../core/appLockGuard';

/** Servicio de archivos del respaldo. En web se usa el campo de texto de la pantalla. */

export function backupFileName(now = Date.now()): string {
    return `llave-respaldo-${new Date(now).toISOString().replace(/[:.]/g, '-')}.json`;
}

export async function canWriteBackupFiles(): Promise<boolean> {
    if (Platform.OS === 'web') return false;
    try {
        return await Sharing.isAvailableAsync();
    } catch {
        return false;
    }
}

/** Escribe el JSON cifrado en documentos y lo entrega al compartir del sistema. */
export async function writeAndShareBackup(text: string): Promise<string> {
    if (Platform.OS === 'web') throw new Error('En web copia el contenido del respaldo');
    const file = new FileSystem.File(FileSystem.Paths.document, backupFileName());
    file.create({ overwrite: true });
    await file.write(text, { encoding: FileSystem.EncodingType.UTF8 });
    if (await Sharing.isAvailableAsync()) {
        await Sharing.shareAsync(file.uri, {
            mimeType: 'application/json',
            dialogTitle: 'Respaldo cifrado de Llave',
            UTI: 'public.json',
        });
    }
    return file.uri;
}

/** Abre el selector de archivos y devuelve el texto; `null` si el usuario cancela. */
export async function pickBackupText(): Promise<string | null> {
    if (Platform.OS === 'web') throw new Error('En web pega el contenido del respaldo');
    return await withAppLockSuspended(async () => {
        const picked = await FileSystem.File.pickFileAsync({
            mimeTypes: ["application/json", "text/plain"],
            multipleFiles: false,
        });
        if (picked.canceled || !picked.result) return null;
        return picked.result.text();
    })
}

