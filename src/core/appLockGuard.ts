import { AppState } from "react-native";

let suspensions = 0;

export const suspendAppLock = (): void => {
    AppState.addEventListener("change", (state) => {
        if (state === "background") suspensions += 1
    })
}


export const resumeAppLock = (): void => {
    AppState.addEventListener("change", (state) => {
        if (state === "active") suspensions = Math.max(0, suspensions - 1);
    })
}

export const isAppLockSuspended = (): boolean => {
    return suspensions > 0;
}

export const withAppLockSuspended = async <T>(operation: () => Promise<T>): Promise<T> => {
    suspendAppLock();
    try {
        return await operation();
    } finally {
        resumeAppLock();
    }
}
