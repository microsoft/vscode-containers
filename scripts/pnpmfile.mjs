/*---------------------------------------------------------------------------------------------
 *  Copyright (c) Microsoft Corporation. All rights reserved.
 *  Licensed under the MIT License. See LICENSE.md in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

/**
 * Selects the package registry for this repository and keeps `pnpm-lock.yaml` identical whether
 * dependencies resolve through public npm or the internal Azure Artifacts feed (see
 * `docs/build-and-dev.md`, Package registry).
 */

import { existsSync, readFileSync } from 'fs';

const AZCODE_REGISTRY = 'https://devdiv.pkgs.visualstudio.com/DevDiv/_packaging/azcode/npm/registry/';

/**
 * Uses the `azcode` feed when the user's configuration has a `tokenHelper` for it, and otherwise
 * leaves the configured registry alone.
 */
function updateConfig(config) {
    if (config.configByUri?.[AZCODE_REGISTRY.replace(/^https:/, '')]?.['@']?.tokenHelper) {
        config.registry = AZCODE_REGISTRY;
        config.registriesByScope = { ...config.registriesByScope, default: AZCODE_REGISTRY };
    }
    return config;
}

const FEED_TARBALL = /^https:\/\/[^/]*pkgs\.(?:visualstudio\.com|dev\.azure\.com)\/.*\/_packaging\//;
const LOCKFILE = new URL('../pnpm-lock.yaml', import.meta.url);

/**
 * For packages resolved through the feed, drops the feed-specific tarball URL, and replaces the
 * SHA-1 integrity the feed often reports with the stronger one already in the lockfile, if any.
 */
function afterAllResolved(lockfile) {
    let committed;
    for (const [key, pkg] of Object.entries(lockfile.packages ?? {})) {
        const resolution = pkg.resolution ?? {};
        if (FEED_TARBALL.test(resolution.tarball ?? '')) {
            delete resolution.tarball;
        }
        if (resolution.integrity?.startsWith('sha1-')) {
            // `packages:` entries in the committed lockfile, e.g. `  'a@1.0.0':\n    resolution: {integrity: sha512-...}`
            committed ??= existsSync(LOCKFILE) ? readFileSync(LOCKFILE, 'utf8') : '';
            const name = key.replace(/\(.*$/, '').replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
            const match = new RegExp(`^ {2}'?${name}'?:\\r?\\n {4}resolution: \\{integrity: (sha(?:256|384|512)-[^,}\\s]+)`, 'm').exec(committed);
            if (match) {
                resolution.integrity = match[1];
            }
        }
    }
    return lockfile;
}

export const hooks = { updateConfig, afterAllResolved };
