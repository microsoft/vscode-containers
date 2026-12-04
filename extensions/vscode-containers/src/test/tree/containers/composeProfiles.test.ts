/*---------------------------------------------------------------------------------------------
 *  Copyright (c) Microsoft Corporation. All rights reserved.
 *  Licensed under the MIT License. See LICENSE.md in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

import { ShellQuoting } from '@microsoft/vscode-processutils';
import { expect } from 'chai';
import { mock } from 'node:test';
import * as vscode from 'vscode';
import { ext } from '../../../extensionVariables';
import { OrchestratorRuntimeManager } from '../../../runtimes/OrchestratorRuntimeManager';
import { buildComposeConfigArgs, getComposeProfilesForContainer, getComposeServiceProfiles } from '../../../tree/containers/composeProfiles';
import { ContainerTreeItem } from '../../../tree/containers/ContainerTreeItem';
import { ComposeServiceLabel } from '../../../utils/composeLabels';

suite("(unit) composeProfiles", () => {
    suite("getComposeProfilesForContainer", () => {
        test("Returns profiles assigned to the container service", () => {
            const container = Object.create(ContainerTreeItem.prototype) as ContainerTreeItem;
            Object.defineProperty(container, 'labels', {
                value: { [ComposeServiceLabel]: 'web' }
            });

            const serviceProfiles = new Map<string, string[]>([
                ['web', ['frontend', 'debug']],
                ['db', ['backend']]
            ]);

            const profiles = getComposeProfilesForContainer(container, serviceProfiles);
            expect(profiles).to.deep.equal(['frontend', 'debug']);
        });

        test("Returns empty array when service has no assigned profiles", () => {
            const container = Object.create(ContainerTreeItem.prototype) as ContainerTreeItem;
            Object.defineProperty(container, 'labels', {
                value: { [ComposeServiceLabel]: 'cache' }
            });

            const serviceProfiles = new Map<string, string[]>([
                ['web', ['frontend']]
            ]);

            const profiles = getComposeProfilesForContainer(container, serviceProfiles);
            expect(profiles).to.deep.equal([]);
        });
    });

    suite("buildComposeConfigArgs", () => {
        test("Strongly quotes wildcard profile, file paths, env file, and project name for compose v2", () => {
            const args = buildComposeConfigArgs(
                true,
                ['/work/compose project/compose.yaml', '/work/compose project/compose & override.yaml'],
                'my project',
                '/work/compose project/.env.local'
            );

            expect(args).to.deep.equal([
                { value: 'compose', quoting: ShellQuoting.Escape },
                { value: '--profile', quoting: ShellQuoting.Escape },
                { value: '*', quoting: ShellQuoting.Strong },
                { value: '--file', quoting: ShellQuoting.Escape },
                { value: '/work/compose project/compose.yaml', quoting: ShellQuoting.Strong },
                { value: '--file', quoting: ShellQuoting.Escape },
                { value: '/work/compose project/compose & override.yaml', quoting: ShellQuoting.Strong },
                { value: '--env-file', quoting: ShellQuoting.Escape },
                { value: '/work/compose project/.env.local', quoting: ShellQuoting.Strong },
                { value: '--project-name', quoting: ShellQuoting.Escape },
                { value: 'my project', quoting: ShellQuoting.Strong },
                { value: 'config', quoting: ShellQuoting.Escape },
                { value: '--format', quoting: ShellQuoting.Escape },
                { value: 'json', quoting: ShellQuoting.Escape },
            ]);
        });

        test("Omits compose subcommand for v1 and omits optional env file and project name when absent", () => {
            const args = buildComposeConfigArgs(false, ['compose.yaml']);

            expect(args).to.deep.equal([
                { value: '--profile', quoting: ShellQuoting.Escape },
                { value: '*', quoting: ShellQuoting.Strong },
                { value: '--file', quoting: ShellQuoting.Escape },
                { value: 'compose.yaml', quoting: ShellQuoting.Strong },
                { value: 'config', quoting: ShellQuoting.Escape },
                { value: '--format', quoting: ShellQuoting.Escape },
                { value: 'json', quoting: ShellQuoting.Escape },
            ]);
        });
    });

    suite("getComposeServiceProfiles", () => {
        let originalOrchestratorManager: typeof ext.orchestratorManager;

        setup(() => {
            originalOrchestratorManager = ext.orchestratorManager;
            ext.orchestratorManager = new OrchestratorRuntimeManager();
        });

        teardown(() => {
            mock.reset();
            ext.orchestratorManager.dispose();
            ext.orchestratorManager = originalOrchestratorManager;
        });

        test("Passes env settings, env-file, quoted args, and retains executable path protection", async () => {
            mock.method(ext.orchestratorManager, 'getClient', async () => ({
                commandName: 'docker',
                composeV2: true,
            }));

            const baseConfig = vscode.workspace.getConfiguration('containers');
            mock.method(vscode.workspace, 'getConfiguration', (section?: string) => {
                if (section === 'containers') {
                    return {
                        ...baseConfig,
                        get: <T>(key: string): T | undefined => {
                            if (key === 'environment') {
                                return { composeTestVar: 'from-settings' } as unknown as T;
                            }
                            return baseConfig.get<T>(key);
                        },
                    };
                }
                return baseConfig;
            });

            let capturedCommand: string | undefined;
            let capturedArgs: unknown;
            let capturedOptions: Record<string, unknown> | undefined;

            const result = await getComposeServiceProfiles(
                '/work/compose project',
                ['/work/compose project/compose.yaml'],
                'my-proj',
                '/work/compose project/.env.local',
                async (command, args, options) => {
                    capturedCommand = command;
                    capturedArgs = args;
                    capturedOptions = options as Record<string, unknown>;
                    return {
                        stdout: 'WARN[0000] orphan container\n{"services":{"api":{"profiles":["backend","dev"]},"db":{}}}',
                        stderr: '',
                    };
                }
            );

            expect(capturedCommand).to.equal('docker');
            expect(capturedArgs).to.deep.equal([
                { value: 'compose', quoting: ShellQuoting.Escape },
                { value: '--profile', quoting: ShellQuoting.Escape },
                { value: '*', quoting: ShellQuoting.Strong },
                { value: '--file', quoting: ShellQuoting.Escape },
                { value: '/work/compose project/compose.yaml', quoting: ShellQuoting.Strong },
                { value: '--env-file', quoting: ShellQuoting.Escape },
                { value: '/work/compose project/.env.local', quoting: ShellQuoting.Strong },
                { value: '--project-name', quoting: ShellQuoting.Escape },
                { value: 'my-proj', quoting: ShellQuoting.Strong },
                { value: 'config', quoting: ShellQuoting.Escape },
                { value: '--format', quoting: ShellQuoting.Escape },
                { value: 'json', quoting: ShellQuoting.Escape },
            ]);
            expect(capturedOptions?.cwd).to.equal('/work/compose project');
            expect(capturedOptions?.allowUnsafeExecutablePath).to.be.undefined;
            expect((capturedOptions?.env as NodeJS.ProcessEnv)?.composeTestVar).to.equal('from-settings');
            expect(result?.get('api')).to.deep.equal(['backend', 'dev']);
            expect(result?.get('db')).to.deep.equal([]);
        });
    });
});
