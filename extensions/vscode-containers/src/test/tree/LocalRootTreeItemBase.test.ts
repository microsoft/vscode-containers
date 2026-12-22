/*---------------------------------------------------------------------------------------------
 *  Copyright (c) Microsoft Corporation. All rights reserved.
 *  Licensed under the MIT License. See LICENSE.md in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

import { IActionContext } from '@microsoft/vscode-azext-utils';
import assert from 'assert';
import { ExtensionContext } from 'vscode';
import { clearContainersFilter, getTreeFilter, setInitialFilterContextValues, shouldShowItem } from '../../commands/filterTree';
import { ext } from '../../extensionVariables';
import { DatedDockerImage, ImagesTreeItem } from '../../tree/images/ImagesTreeItem';
import { TestMemento } from '../TestMemento';

const containersFilterKey = 'vscode-containers.filters.containers';
const imagesFilterKey = 'vscode-containers.filters.images';

class TestImagesTreeItem extends ImagesTreeItem {
    public constructor(private readonly items: DatedDockerImage[]) {
        super(undefined);
    }

    public override async getItems(): Promise<DatedDockerImage[]> {
        return this.items;
    }
}

function createContext(): IActionContext {
    return {
        telemetry: {
            measurements: {},
            properties: {},
        },
    } as IActionContext;
}

async function setFilters(containers?: string, images?: string): Promise<void> {
    await ext.context.workspaceState.update(containersFilterKey, containers);
    await ext.context.workspaceState.update(imagesFilterKey, images);
    setInitialFilterContextValues();
}

suite('(unit) LocalRootTreeItemBase filtering', () => {
    let originalContext: typeof ext.context;
    let originalActivityMeasurementService: typeof ext.activityMeasurementService;

    suiteSetup(() => {
        originalContext = ext.context;
        originalActivityMeasurementService = ext.activityMeasurementService;
        ext.context = {
            globalState: new TestMemento(),
            workspaceState: new TestMemento(),
        } as unknown as ExtensionContext;
        ext.activityMeasurementService = {
            recordActivity: () => undefined,
        } as unknown as typeof ext.activityMeasurementService;
    });

    suiteTeardown(() => {
        ext.context = originalContext;
        ext.activityMeasurementService = originalActivityMeasurementService;
    });

    teardown(async () => {
        await setFilters();
    });

    test('distinguishes no filter matches from a genuinely empty runtime', async () => {
        await setFilters(undefined, 'missing');

        const existingImage: DatedDockerImage = {
            createdAt: new Date(0),
            id: 'sha256:1234',
            image: {
                image: 'alpine',
                originalName: 'alpine:latest',
                tag: 'latest',
            },
        };

        const filteredItems = await new TestImagesTreeItem([existingImage])
            .loadMoreChildrenImpl(true, createContext());

        assert.deepStrictEqual(filteredItems.map(item => item.label), [
            'No items match the current filter',
            'Clear Filter',
        ]);
        assert.strictEqual(filteredItems[1].commandId, 'vscode-containers.images.clearFilter');

        const emptyItems = await new TestImagesTreeItem([])
            .loadMoreChildrenImpl(true, createContext());

        assert.deepStrictEqual(emptyItems.map(item => item.label), ['No items found']);
    });

    test('clearing the Containers filter recovers items without resetting Images', async () => {
        await setFilters('missing', 'alpine');

        assert.strictEqual(shouldShowItem('containers', 'test container'), false);
        assert.strictEqual(shouldShowItem('images', 'alpine:latest'), true);

        const originalContainersRoot = ext.containersRoot;
        ext.containersRoot = {
            refresh: async () => undefined,
        } as unknown as typeof ext.containersRoot;

        try {
            await clearContainersFilter(createContext());
        } finally {
            ext.containersRoot = originalContainersRoot;
        }

        assert.strictEqual(getTreeFilter('containers').isActive, false);
        assert.strictEqual(shouldShowItem('containers', 'test container'), true);
        assert.strictEqual(getTreeFilter('images').filterText, 'alpine');
        assert.strictEqual(shouldShowItem('images', 'other image'), false);
    });
});
