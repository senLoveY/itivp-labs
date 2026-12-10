'use strict';

module.exports = {
  async up(query, Sequelize) {
    await query.sequelize.transaction(async transaction => {
      const account = {
        type: Sequelize.INTEGER,
        primaryKey: true,
        allowNull: false,
        references: { model: 'Users', key: 'id' },
        onDelete: 'CASCADE'
      };
      await query.createTable('Mutes', {
        userId: account,
        mutedUserId: account,
        createdAt: { type: Sequelize.DATE, allowNull: false }
      }, { transaction });
      await query.addIndex('Mutes', ['mutedUserId'], { transaction });
      await query.sequelize.query(
        'ALTER TABLE "Mutes" ADD CONSTRAINT mutes_distinct_users CHECK ("userId" <> "mutedUserId")',
        { transaction }
      );
    });
  },

  async down(query) {
    await query.dropTable('Mutes');
  }
};
