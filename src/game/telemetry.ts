import RundotGameAPI from '@series-inc/rundot-game-sdk/api';

/** Safe analytics wrapper: never throws, works without the RUN host. */
export function track(name: string, props?: Record<string, unknown>): void {
    try {
        RundotGameAPI.analytics.recordCustomEvent(name, props ?? {});
    } catch {
        /* host unavailable */
    }
}
