/*---------------------------------------------------------------------------------------------
 *  Copyright (c) Microsoft Corporation. All rights reserved.
 *  Licensed under the MIT License. See LICENSE.md in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

import { AzExtTreeDataProvider, createTestActionContext } from '@microsoft/vscode-azext-utils';
import assert from 'assert';
import { ComposeProfileGroupTreeItem } from '../../tree/containers/ComposeProfileGroupTreeItem';
import { ContainerGroupTreeItem } from '../../tree/containers/ContainerGroupTreeItem';
import { ContainerTreeItem } from '../../tree/containers/ContainerTreeItem';
import { multiSelectNodes } from '../../utils/multiSelectNodes';

function makeContainer(id: string, parent?: ComposeProfileGroupTreeItem): ContainerTreeItem {
    return new ContainerTreeItem(parent, {
        id,
        name: `name-${id}`,
        labels: {},
        image: { originalName: 'test-image' },
        ports: [],
        networks: [],
        createdAt: new Date(0),
        state: 'running',
        showFiles: false,
    });
}

suite('(unit) multiSelectNodes', () => {
    test('Deduplicates shared container items by containerId while preserving order', async () => {
        const context = await createTestActionContext();
        const tree = {} as AzExtTreeDataProvider;
        const parentGroup = Object.create(ContainerGroupTreeItem.prototype) as ContainerGroupTreeItem;
        const profileA = Object.create(ComposeProfileGroupTreeItem.prototype) as ComposeProfileGroupTreeItem;
        const profileB = Object.create(ComposeProfileGroupTreeItem.prototype) as ComposeProfileGroupTreeItem;
        Object.defineProperty(profileA, 'parent', { value: parentGroup });
        Object.defineProperty(profileB, 'parent', { value: parentGroup });

        const sharedInA = makeContainer('shared-id', profileA);
        const uniqueInA = makeContainer('unique-id', profileA);
        const sharedInB = makeContainer('shared-id', profileB);

        const selected = await multiSelectNodes(
            context,
            tree,
            ContainerTreeItem.allContextRegExp,
            sharedInA,
            [sharedInA, uniqueInA, sharedInB]
        );

        assert.strictEqual(selected.length, 2);
        assert.strictEqual(selected[0], sharedInA);
        assert.strictEqual(selected[1], uniqueInA);
    });
});
