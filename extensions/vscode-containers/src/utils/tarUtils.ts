/*---------------------------------------------------------------------------------------------
 *  Copyright (c) Microsoft Corporation. All rights reserved.
 *  Licensed under the MIT License. See LICENSE.md in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

import * as stream from 'stream';
import { finished } from 'stream/promises';
import * as vscode from 'vscode';
import { getTar } from './lazyPackages';

/**
 * Unpack the first file in a tar stream without writing to disk.
 * Waits for both archive consumption and the destination to finish.
 * @param source The archive stream to unpack
 * @param destination The destination stream to unpack to
 * @returns A promise that resolves after extraction completes
 */
export async function tarUnpackStream(source: stream.Readable, destination: stream.Writable): Promise<void> {
    const tar = await getTar();

    // tar stops reading at the end of the archive. Give it an iterator that it can't close, so the
    // rest of the source is still read and a failure after the archive still rejects.
    const chunks = source[Symbol.asyncIterator]();
    const input: AsyncIterable<Uint8Array> = {
        [Symbol.asyncIterator]: () => ({
            next: () => chunks.next(),
            return: () => Promise.resolve({ done: true, value: undefined }),
        }),
    };

    let body: stream.Readable | undefined;
    const destinationDone = finished(destination, { cleanup: true });
    const sourceDone = (async () => {
        for await (const entry of tar.entries(input, { strict: true })) {
            if (!body) {
                body = stream.Readable.fromWeb(entry.body);
                body.pipe(destination);
                await Promise.all([finished(body), destinationDone]);
            }
        }

        if (!body) {
            throw new Error(vscode.l10n.t('The container file archive contains no file.'));
        }

        while (!(await chunks.next()).done) {
            // Discard anything after the archive
        }
    })();

    try {
        await Promise.all([sourceDone, destinationDone]);
    } catch (error) {
        const failure = error instanceof Error ? error : new Error(String(error));
        body?.unpipe(destination);
        body?.destroy();
        destination.destroy(failure);
        source.destroy();
        await Promise.allSettled([sourceDone, destinationDone]);
        throw error;
    }
}

/**
 * Given a single file as a buffer, returns a stream of tarball
 * data containing that file.
 * @param source The source file as a buffer.
 * @param sourceFileName The name of the source file (will be written
 * into the tarball)
 * @param atime Optional date when the file was last accessed
 * @param mtime Optional date when the file was last modified
 * @param ctime Optional date when the file was created
 * @param mode Optional unix file mode specifier
 * @param gid Optional unix group id specifier
 * @param uid Optional unix user id specifier
 * @returns A stream to read tarball data from
 */
export async function tarPackStream(source: Buffer, sourceFileName: string, atime: Date = new Date(), mtime: Date = new Date(), ctime: Date = new Date(), mode?: number, gid?: number, uid?: number): Promise<NodeJS.ReadableStream> {
    const tar = await getTar();

    const entry = new tar.WriteEntry({ path: sourceFileName, size: source.length, atime, mtime, ctime, mode, gid, uid }, source);
    return stream.Readable.fromWeb(tar.create({ portable: true }, [entry]));
}
