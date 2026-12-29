/*---------------------------------------------------------------------------------------------
 *  Copyright (c) Microsoft Corporation. All rights reserved.
 *  Licensed under the MIT License. See LICENSE.md in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

import { IActionContext } from '@microsoft/vscode-azext-utils';
import { ListContainersItem } from '@microsoft/vscode-container-client';
import assert from 'assert';
import { ext } from '../../extensionVariables';
import { LocalChildGroupType, LocalChildType, LocalRootTreeItemBase } from '../../tree/LocalRootTreeItemBase';
import { ITreeArraySettingInfo, ITreeSettingInfo } from '../../tree/settings/ITreeSettingInfo';
import { TreePrefix } from '../../tree/TreePrefix';
import { runtimeInstallStatusProvider } from '../../utils/RuntimeInstallStatusProvider';

class TestRootTreeItem extends LocalRootTreeItemBase<ListContainersItem, 'ContainerId'> {
    public readonly label = 'Test';
    public readonly treePrefix: TreePrefix = 'containers';
    public readonly configureExplorerTitle = 'Test';
    public readonly childType: LocalChildType<ListContainersItem> = undefined;
    public readonly childGroupType: LocalChildGroupType<ListContainersItem, 'ContainerId'> = undefined;
    public readonly labelSettingInfo: ITreeSettingInfo<'ContainerId'> = { properties: [], defaultProperty: 'ContainerId' };
    public readonly descriptionSettingInfo: ITreeArraySettingInfo<'ContainerId'> = { properties: [], defaultProperty: [] };
    public readonly groupBySettingInfo: ITreeSettingInfo<'ContainerId' | 'None'> = { properties: [], defaultProperty: 'None' };

    public isConnected: boolean = false;

    public getItems(): Promise<ListContainersItem[]> {
        return this.isConnected ? Promise.resolve([]) : Promise.reject(new Error('Cannot connect'));
    }

    public getPropertyValue(item: ListContainersItem): string {
        return item.id;
    }

    public getChildTypeLabel(): string {
        return 'test';
    }
}

suite('(unit) LocalRootTreeItemBase connection errors', () => {
    const installedMessage = 'Failed to connect. Is Test Runtime installed?';
    const runningMessage = 'Failed to connect. Is Test Runtime running?';

    let originalActivityMeasurementService: typeof ext.activityMeasurementService;
    let originalRuntimeManager: typeof ext.runtimeManager;
    let originalIsRuntimeInstalled: typeof runtimeInstallStatusProvider.isRuntimeInstalled;

    let isRuntimeInstalled: boolean;
    let root: TestRootTreeItem;

    setup(() => {
        originalActivityMeasurementService = ext.activityMeasurementService;
        originalRuntimeManager = ext.runtimeManager;
        originalIsRuntimeInstalled = runtimeInstallStatusProvider.isRuntimeInstalled;

        ext.activityMeasurementService = { recordActivity: () => Promise.resolve() } as unknown as typeof ext.activityMeasurementService;
        ext.runtimeManager = { getClient: () => Promise.resolve({ displayName: 'Test Runtime' }) } as unknown as typeof ext.runtimeManager;
        runtimeInstallStatusProvider.isRuntimeInstalled = () => Promise.resolve(isRuntimeInstalled);

        root = new TestRootTreeItem(undefined);
    });

    teardown(() => {
        ext.activityMeasurementService = originalActivityMeasurementService;
        ext.runtimeManager = originalRuntimeManager;
        runtimeInstallStatusProvider.isRuntimeInstalled = originalIsRuntimeInstalled;
    });

    async function refreshAndGetFirstLabel(): Promise<string> {
        const context = { telemetry: { properties: {}, measurements: {} } } as unknown as IActionContext;
        const children = await root.loadMoreChildrenImpl(true, context);
        return children[0].label;
    }

    test('Asks if the runtime is installed when it is not', async () => {
        isRuntimeInstalled = false;

        assert.strictEqual(await refreshAndGetFirstLabel(), installedMessage);
    });

    test('Asks if the runtime is running when it stops after a successful connection', async () => {
        isRuntimeInstalled = true;
        root.isConnected = true;
        assert.strictEqual(await refreshAndGetFirstLabel(), 'No items found');

        root.isConnected = false;

        assert.strictEqual(await refreshAndGetFirstLabel(), runningMessage);
    });

    test('Asks if the runtime is running once it is found after not being installed', async () => {
        isRuntimeInstalled = false;
        assert.strictEqual(await refreshAndGetFirstLabel(), installedMessage);

        isRuntimeInstalled = true;

        assert.strictEqual(await refreshAndGetFirstLabel(), runningMessage);
    });
});
