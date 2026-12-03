/*---------------------------------------------------------------------------------------------
 *  Copyright (c) Microsoft Corporation. All rights reserved.
 *  Licensed under the MIT License. See LICENSE.md in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

import { IActionContext } from "@microsoft/vscode-azext-utils";
import * as vscode from "vscode";
import { ext } from "../extensionVariables";
import { TreePrefix } from "../tree/TreePrefix";

interface TreeFilterState {
    filterText: string;
    isActive: boolean;
}

const treeFilters = new Map<TreePrefix, TreeFilterState>();
const filterMementoKeyPrefix = "vscode-containers.filters";

// Only support filtering for containers and images
const contextKeys: Partial<Record<TreePrefix, string>> = {
    containers: "vscode-containers:containersFiltered",
    images: "vscode-containers:imagesFiltered",
};

export function getTreeFilter(treePrefix: TreePrefix): TreeFilterState {
    return treeFilters.get(treePrefix) || { filterText: "", isActive: false };
}

function getFilterMementoKey(treePrefix: TreePrefix): string {
    return `${filterMementoKeyPrefix}.${treePrefix}`;
}

function loadPersistedTreeFilter(treePrefix: TreePrefix): void {
    const persistedFilter = ext.context.workspaceState
        .get<string | undefined>(getFilterMementoKey(treePrefix))
        ?.toLowerCase();

    if (persistedFilter) {
        treeFilters.set(treePrefix, {
            filterText: persistedFilter,
            isActive: true,
        });
    } else {
        clearTreeFilter(treePrefix);
    }
}

function setTreeFilter(treePrefix: TreePrefix, filterText: string): void {
    const normalizedFilterText = filterText.toLowerCase();

    treeFilters.set(treePrefix, {
        filterText: normalizedFilterText,
        isActive: normalizedFilterText.length > 0,
    });
    void ext.context.workspaceState.update(
        getFilterMementoKey(treePrefix),
        normalizedFilterText || undefined
    );
    setFilterContextValue(treePrefix, normalizedFilterText.length > 0);
}

function clearTreeFilter(treePrefix: TreePrefix): void {
    treeFilters.delete(treePrefix);
    void ext.context.workspaceState.update(
        getFilterMementoKey(treePrefix),
        undefined
    );
    setFilterContextValue(treePrefix, false);
}

function setFilterContextValue(treePrefix: TreePrefix, value: boolean): void {
    const contextKey = contextKeys[treePrefix];
    if (contextKey) {
        void vscode.commands.executeCommand("setContext", contextKey, value);
    }
}

export function setInitialFilterContextValues(): void {
    for (const treePrefix of Object.keys(contextKeys) as TreePrefix[]) {
        loadPersistedTreeFilter(treePrefix);
        const filter = getTreeFilter(treePrefix);
        setFilterContextValue(treePrefix, filter.isActive);
        updateTreeViewTitle(treePrefix);
    }
}

/**
 * @param filterText The filter pattern (already lowercase)
 * @param searchableText The text to search in (already lowercase)
 */
function fuzzyMatch(filterText: string, searchableText: string): boolean {
    let filterIndex = 0;
    let searchIndex = 0;

    while (
        filterIndex < filterText.length &&
        searchIndex < searchableText.length
    ) {
        if (filterText[filterIndex] === searchableText[searchIndex]) {
            filterIndex++;
        }
        searchIndex++;
    }

    return filterIndex === filterText.length;
}

export function shouldShowItem(
    treePrefix: TreePrefix,
    searchableText: string
): boolean {
    const filter = getTreeFilter(treePrefix);
    if (!filter.isActive) {
        return true;
    }

    const lowerSearchableText = searchableText.toLowerCase();

    if (lowerSearchableText.includes(filter.filterText)) {
        return true;
    }

    return fuzzyMatch(filter.filterText, lowerSearchableText);
}

/**
 * Command to filter a tree view
 */
async function filterTreeView(
    context: IActionContext,
    treePrefix: TreePrefix
): Promise<void> {
    const currentFilter = getTreeFilter(treePrefix);
    const clearFilterLabel = vscode.l10n.t("$(clear-all) Clear Filter");

    const quickPick = vscode.window.createQuickPick();
    // Whole strings per tree, rather than a tree name inserted into one string, so each can be translated naturally
    switch (treePrefix) {
        case "containers":
            quickPick.placeholder = vscode.l10n.t(
                "Filter containers... (Press Enter to apply, Esc to cancel)"
            );
            quickPick.title = vscode.l10n.t("Filter Containers");
            break;
        case "images":
            quickPick.placeholder = vscode.l10n.t(
                "Filter images... (Press Enter to apply, Esc to cancel)"
            );
            quickPick.title = vscode.l10n.t("Filter Images");
            break;
    }
    quickPick.value = currentFilter.filterText;

    if (currentFilter.isActive) {
        quickPick.items = [
            {
                label: clearFilterLabel,
                description: vscode.l10n.t(
                    'Currently filtering by: "{0}"',
                    currentFilter.filterText
                ),
            },
        ];
    }

    quickPick.onDidAccept(() => {
        void (async () => {
            const value = quickPick.value.trim();
            const selectedItem = quickPick.selectedItems[0];

            // Check if "Clear Filter" was selected
            if (selectedItem?.label === clearFilterLabel) {
                clearTreeFilter(treePrefix);
                context.telemetry.properties.action = "clearFilter";
            } else if (value) {
                setTreeFilter(treePrefix, value);
                context.telemetry.properties.action = "applyFilter";
                context.telemetry.properties.filterLength =
                    value.length.toString();
            } else {
                clearTreeFilter(treePrefix);
                context.telemetry.properties.action = "clearFilter";
            }

            quickPick.hide();
            await refreshTreeView(treePrefix);
        })().catch((error) => {
            void vscode.window.showErrorMessage(
                vscode.l10n.t("Failed to apply filter: {0}", String(error))
            );
        });
    });

    quickPick.onDidHide(() => {
        quickPick.dispose();
    });

    quickPick.show();
}

/**
 * Update the tree view title to show filter status
 */
function updateTreeViewTitle(treePrefix: TreePrefix): void {
    const filter = getTreeFilter(treePrefix);
    const treeView = getTreeViewForPrefix(treePrefix);

    if (!treeView) {
        return;
    }

    if (filter.isActive) {
        treeView.description = vscode.l10n.t(
            'Filtered: "{0}"',
            filter.filterText
        );
    } else {
        treeView.description = undefined;
    }
}

function getTreeViewForPrefix(
    treePrefix: TreePrefix
): vscode.TreeView<unknown> | undefined {
    switch (treePrefix) {
        case "containers":
            return ext.containersTreeView;
        case "images":
            return ext.imagesTreeView;
        default:
            return undefined;
    }
}

async function refreshTreeView(treePrefix: TreePrefix): Promise<void> {
    updateTreeViewTitle(treePrefix);

    // Get the root and refresh it
    const root = getTreeRootForPrefix(treePrefix);
    if (root) {
        await root.refresh(undefined);
    }
}

function getTreeRootForPrefix(
    treePrefix: TreePrefix
): { refresh(context: IActionContext): Promise<void> } | undefined {
    switch (treePrefix) {
        case "containers":
            return ext.containersRoot;
        case "images":
            return ext.imagesRoot;
        default:
            return undefined;
    }
}

export async function filterContainersTree(
    context: IActionContext
): Promise<void> {
    await filterTreeView(context, "containers");
}

export async function filterImagesTree(context: IActionContext): Promise<void> {
    await filterTreeView(context, "images");
}

export async function clearContainersFilter(
    context: IActionContext
): Promise<void> {
    clearTreeFilter("containers");
    context.telemetry.properties.action = "clearFilter";
    await refreshTreeView("containers");
}

export async function clearImagesFilter(
    context: IActionContext
): Promise<void> {
    clearTreeFilter("images");
    context.telemetry.properties.action = "clearFilter";
    await refreshTreeView("images");
}
