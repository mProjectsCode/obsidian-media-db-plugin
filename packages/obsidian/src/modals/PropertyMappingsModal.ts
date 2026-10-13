import type { ButtonComponent } from 'obsidian';
import { Modal, Notice, Setting, SettingGroup } from 'obsidian';
import type MediaDbPlugin from 'packages/obsidian/src/main';
import type { PropertyMappingData, PropertyMappingModelData } from 'packages/obsidian/src/settings/PropertyMapping';
import { PropertyMappingModel, PropertyMappingOption } from 'packages/obsidian/src/settings/PropertyMapping';
import type { MediaType } from 'packages/obsidian/src/utils/MediaType';

export class PropertyMappingsModal extends Modal {
	private readonly draft: PropertyMappingModelData;
	private validationEl!: HTMLElement;
	private saveButton!: ButtonComponent;

	constructor(
		private readonly plugin: MediaDbPlugin,
		mediaType: MediaType,
		private readonly mediaName: string,
	) {
		super(plugin.app);
		const model = plugin.settings.propertyMappingModels.find(model => model.type === mediaType);
		this.draft = structuredClone(model ?? { type: mediaType, properties: [] });
	}

	override onOpen(): void {
		this.setTitle(`${this.mediaName}: property mappings`);
		this.contentEl.createEl('p', { text: 'Customize metadata properties, then save the complete mapping.' });
		for (const property of this.draft.properties) {
			this.renderProperty(property);
		}

		this.validationEl = this.contentEl.createDiv({ cls: 'media-db-plugin-property-mapping-validation' });
		this.validationEl.setAttribute('role', 'status');

		new Setting(this.contentEl)
			.addButton(button => button.setButtonText('Cancel').onClick(() => this.close()))
			.addButton(button => {
				this.saveButton = button;
				button
					.setButtonText('Save')
					.setCta()
					.onClick(async () => {
						if (!this.validate()) {
							return;
						}
						const index = this.plugin.settings.propertyMappingModels.findIndex(model => model.type === this.draft.type);
						if (index === -1) {
							return;
						}

						const previous = this.plugin.settings.propertyMappingModels[index];
						this.plugin.settings.propertyMappingModels[index] = structuredClone(this.draft);
						button.setDisabled(true);
						try {
							await this.plugin.saveSettings();
							this.close();
							new Notice(`Property mappings for ${this.mediaName} saved.`);
						} catch {
							this.plugin.settings.propertyMappingModels[index] = previous;
							this.validationEl.setText('Could not save property mappings. Please try again.');
							this.validationEl.removeClass('media-db-plugin-hidden');
							button.setDisabled(false);
						}
					});
			});
		this.validate();
	}

	private renderProperty(property: PropertyMappingData): void {
		const group = new SettingGroup(this.contentEl).setHeading(property.property);
		if (property.locked) {
			group.addSetting(setting => {
				setting.setName('Required property').setDesc('This property cannot be renamed or removed.');
			});
			return;
		}

		let renameSetting: Setting;
		group.addSetting(setting => {
			setting.setName('Mapping').addDropdown(dropdown =>
				dropdown
					.addOptions({ default: 'Keep original name', remap: 'Rename', remove: 'Remove' })
					.setValue(property.mapping)
					.onChange(value => {
						property.mapping = value as PropertyMappingOption;
						renameSetting.settingEl.toggleClass('media-db-plugin-hidden', property.mapping !== PropertyMappingOption.Map);
						this.validate();
					}),
			);
		});
		group.addSetting(setting => {
			renameSetting = setting;
			setting.settingEl.toggleClass('media-db-plugin-hidden', property.mapping !== PropertyMappingOption.Map);
			setting.setName('New name').addText(text =>
				text.setValue(property.newProperty).onChange(value => {
					property.newProperty = value;
					this.validate();
				}),
			);
		});
		group.addSetting(setting => {
			setting
				.setName('Convert to wikilinks')
				.setDesc('Wrap values in [[double brackets]].')
				.addToggle(toggle =>
					toggle.setValue(property.wikilink ?? false).onChange(value => {
						property.wikilink = value;
					}),
				);
		});
	}

	private validate(): boolean {
		const result = PropertyMappingModel.fromJSON(this.draft).validate();
		this.validationEl.setText(result.err?.message ?? '');
		this.validationEl.toggleClass('media-db-plugin-hidden', result.res);
		this.saveButton.setDisabled(!result.res);
		return result.res;
	}

	override onClose(): void {
		this.contentEl.empty();
	}
}
