/*---------------------------------------------------------------------------------------------
 *  Copyright (c) Microsoft Corporation. All rights reserved.
 *  Licensed under the MIT License. See LICENSE.md in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

import { createTestActionContext } from '@microsoft/vscode-azext-utils';
import assert from 'assert';
import { mock } from 'node:test';
import { ext } from '../../../extensionVariables';
import { LocalRootTreeItemBase } from '../../../tree/LocalRootTreeItemBase';
import { ComposeProfileGroupTreeItem } from '../../../tree/containers/ComposeProfileGroupTreeItem';
import { ContainerGroupTreeItem } from '../../../tree/containers/ContainerGroupTreeItem';
import { ContainerProperty, NonComposeGroupName, composeProjectLabel, swarmStackNamespaceLabel } from '../../../tree/containers/ContainerProperties';
import { ContainerTreeItem } from '../../../tree/containers/ContainerTreeItem';
import { DockerContainerInfo } from '../../../tree/containers/ContainersTreeItem';

function makeParent(groupBySetting: ContainerProperty): LocalRootTreeItemBase<DockerContainerInfo, ContainerProperty> {
    return {
        groupBySetting,
        childType: ContainerTreeItem,
        compareChildrenImpl: () => 0,
        treeDataProvider: { refresh: async () => undefined, refreshUIOnly: () => undefined },
    } as unknown as LocalRootTreeItemBase<DockerContainerInfo, ContainerProperty>;
}

function makeContainerInfo(labels?: { [key: string]: string }, id: string = 'abc', name: string = 'c'): DockerContainerInfo {
    return {
        id,
        name,
        labels: labels ?? {},
        image: { originalName: 'test-image' },
        ports: [],
        networks: [],
        createdAt: new Date(0),
        state: 'running',
        showFiles: false,
    } as unknown as DockerContainerInfo;
}

suite('(unit) ContainerGroupTreeItem.contextValue', () => {
    test('Is "containerGroup;composeGroup" for a compose project group', () => {
        const group = new ContainerGroupTreeItem(
            makeParent('Compose Project Name'),
            'my-project',
            [makeContainerInfo({ [composeProjectLabel]: 'my-project' })]
        );
        assert.strictEqual(group.contextValue, 'containerGroup;composeGroup');
    });

    test('Is "containerGroup" for a Docker Swarm stack group (suppresses compose commands)', () => {
        const group = new ContainerGroupTreeItem(
            makeParent('Compose Project Name'),
            'my-stack',
            [makeContainerInfo({ [swarmStackNamespaceLabel]: 'my-stack' })]
        );
        assert.strictEqual(group.contextValue, 'containerGroup');
    });

    test('Is "containerGroup" for the individual containers group', () => {
        const group = new ContainerGroupTreeItem(
            makeParent('Compose Project Name'),
            NonComposeGroupName,
            [makeContainerInfo({ [composeProjectLabel]: 'my-project' })]
        );
        assert.strictEqual(group.contextValue, 'containerGroup');
    });
});

suite('(unit) ContainerGroupTreeItem.deleteTreeItemImpl', () => {
    teardown(() => {
        mock.reset();
    });

    test('Deletes each shared container once even when profile sub-groups duplicate it', async () => {
        const shared = makeContainerInfo({ [composeProjectLabel]: 'my-project' }, 'shared-id', 'shared');
        const unique = makeContainerInfo({ [composeProjectLabel]: 'my-project' }, 'unique-id', 'unique');
        const group = new ContainerGroupTreeItem(
            makeParent('Compose Project Name'),
            'my-project',
            [shared, unique]
        );

        const serviceProfiles = new Map<string, string[]>([
            ['shared', ['alpha', 'beta']],
            ['unique', ['alpha']],
        ]);
        const alphaGroup = new ComposeProfileGroupTreeItem(group, 'alpha', [shared, unique], 'alpha', serviceProfiles);
        const betaGroup = new ComposeProfileGroupTreeItem(group, 'beta', [shared], 'beta', serviceProfiles);
        // Simulate loadMoreChildrenImpl populating _profileChildren with profile folders
        Reflect.set(group, '_profileChildren', [alphaGroup, betaGroup]);

        const removedIds: string[] = [];
        mock.method(ext, 'runWithDefaults', async (callback: (client: { removeContainers: (opts: { containers: string[] }) => Promise<void> }) => Promise<void>) => {
            await callback({
                removeContainers: async (opts) => {
                    removedIds.push(...opts.containers);
                },
            });
        });

        const context = await createTestActionContext();
        await group.deleteTreeItemImpl(context);

        assert.deepStrictEqual(removedIds, ['shared-id', 'unique-id']);
    });
});
